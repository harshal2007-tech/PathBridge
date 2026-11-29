// PathBridge web client. Talks only to its own /api (same origin). All data is rendered with textContent.
"use strict";

const CATS = {
  Hackathons: "HK", Competitions: "CP", Internships: "IN", Jobs: "JB", Scholarships: "SC", Events: "EV",
  "Courses and Certifications": "CC", "Mentorship Programs": "MP",
};
const STATUSES = ["Interested", "Saved", "Applied", "Interview", "Selected", "Rejected"];
const EDU = ["High School", "Undergraduate", "Postgraduate", "Graduate"];
const DEGREES = ["B.Tech / B.E.", "B.Sc", "BCA", "B.Com", "BBA", "B.A.", "M.Tech / M.E.", "M.Sc", "MCA", "MBA", "Diploma", "Class 11-12", "Other"];
const PORTALS = [
  ["National Scholarship Portal (Govt. of India)", "https://scholarships.gov.in/"],
  ["AICTE Scholarships & Schemes", "https://www.aicte-india.org/schemes/students-development-schemes"],
  ["Buddy4Study", "https://www.buddy4study.com/scholarships"],
];
const PAGE = 12;
const S = { me: null, saved: new Set(), apps: [], dash: null, stats: null, cache: new Map() };

// ---------- helpers ----------
const $ = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
};
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === "https:" ? x.href : null; } catch { return null; } };
const daysLeft = (d) => Math.ceil((new Date(d + "T23:59:59") - new Date()) / 86400000);
const fmt = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
function toast(msg) { const t = $("div", { class: "toast", text: msg, role: "status" }); document.body.append(t); setTimeout(() => t.remove(), 2200); }

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(`/api/${path}`, {
    method, credentials: "same-origin",
    headers: method === "GET" ? {} : { "Content-Type": "application/json", "X-Requested-With": "PathBridge" },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j;
  try { j = await res.json(); } catch { j = { ok: false, error: "Unexpected server response." }; }
  if (res.status === 401 && S.me) { S.me = null; renderNav(); }
  if (!j.ok) throw Object.assign(new Error(j.error || "Request failed"), { status: res.status });
  return j.data;
}

async function refreshUser() {
  try { const me = await api("auth?action=me"); S.me = me.signedIn ? me : null; } catch { S.me = null; }
  if (S.me) {
    const [saved, apps] = await Promise.all([api("saved"), api("applications")]);
    S.saved = new Set(saved); S.apps = apps;
  } else { S.saved = new Set(); S.apps = []; S.dash = null; }
  renderNav();
}
function requireLogin(next) {
  sessionStorage.setItem("pb_next", next || location.hash);
  location.hash = "#/signin";
}
async function toggleSave(id) {
  if (!S.me) return requireLogin();
  try {
    if (S.saved.has(id)) { await api("saved", { method: "DELETE", body: { opportunityId: id } }); S.saved.delete(id); toast("Removed from saved"); }
    else { await api("saved", { method: "POST", body: { opportunityId: id } }); S.saved.add(id); toast("Saved to your account"); }
    S.dash = null; render();
  } catch (e) { toast(e.message); }
}
async function track(id) {
  if (!S.me) return requireLogin();
  try {
    const r = await api("applications", { method: "POST", body: { opportunityId: id } });
    toast(r.created ? "Added to your tracker" : "Already tracking");
    S.apps = await api("applications"); S.dash = null; render();
  } catch (e) { toast(e.message); }
}
async function getOpp(id) {
  if (S.cache.has(id)) return S.cache.get(id);
  const o = await api(`opportunities?id=${encodeURIComponent(id)}`);
  S.cache.set(id, o); return o;
}
async function dashboard() { if (!S.dash) S.dash = await api("dashboard"); return S.dash; }

function deadlineChip(d) {
  const n = daysLeft(d);
  if (n <= 7) return $("span", { class: "chip warn", text: n <= 0 ? "Closes today" : `${n}d left` });
  return $("span", { class: "chip", text: `Due ${fmt(d)}` });
}
const sourceChip = (o) => $("span", { class: "chip neon", text: `Listed on ${o.SOURCE_NAME}` });

function facts(o) {
  const c = o.CATEGORY;
  const rows = ["Hackathons", "Competitions"].includes(c)
    ? [["Prize", o.STIPEND], ["Team", o.TEAM_SIZE || "See rules"], ["Mode", o.MODE], ["Themes", (o.THEMES || o.TAGS || "").replaceAll(",", ", ")]]
    : ["Internships", "Jobs"].includes(c)
      ? [["Pay", o.STIPEND || "Not disclosed"], ["Location", o.LOCATION], ["Skills", (o.REQUIRED_SKILLS || "-").replaceAll(",", ", ")], ["Eligibility", o.ELIGIBILITY_TEXT]]
      : [["Amount / reward", o.STIPEND || "See source"], ["Eligibility", o.ELIGIBILITY_TEXT], ["Mode", o.MODE], ["Location", o.LOCATION]];
  return $("div", { class: "facts" }, rows.filter(([, v]) => v).map(([k, v]) => $("div", {}, `${k}: `, $("b", { text: String(v).slice(0, 60) }))));
}

function card(o) {
  S.cache.set(o.OPPORTUNITY_ID, o);
  const isSaved = S.saved.has(o.OPPORTUNITY_ID);
  return $("article", { class: "card" },
    $("div", { class: "head" }, $("div", { class: "ic", text: CATS[o.CATEGORY] || "PB" }),
      $("div", { style: "flex:1" }, $("div", { class: "t", text: o.TITLE }), $("div", { class: "o", text: o.ORGANIZATION })),
      o.match != null ? $("div", { style: "text-align:right" }, $("b", { style: "color:var(--neon);font-size:1.15rem", text: `${o.match}%` }), $("div", { class: "src", style: "margin:0", text: "match" })) : null),
    $("div", { class: "chips" }, deadlineChip(o.DEADLINE), $("span", { class: "chip", text: o.CATEGORY }), sourceChip(o),
      o.eligible === true ? $("span", { class: "chip neon", text: "Eligible" }) : null),
    facts(o),
    o.DESCRIPTION ? $("div", { class: "desc", text: o.DESCRIPTION.slice(0, 170) + (o.DESCRIPTION.length > 170 ? "..." : "") }) : null,
    (o.reasons || []).slice(0, 2).map((r) => $("div", { class: "src", style: "color:var(--green)", text: `✓ ${r}` })),
    $("div", { class: "src", text: `Source: ${o.SOURCE_NAME}${o.LAST_CHECKED_AT ? " · updated " + fmt(o.LAST_CHECKED_AT) : ""}` }),
    $("div", { class: "actions" },
      $("a", { class: "btn primary sm", href: `#/opportunity/${encodeURIComponent(o.OPPORTUNITY_ID)}`, text: "Details" }),
      $("button", { class: "btn sm", onclick: () => toggleSave(o.OPPORTUNITY_ID), text: isSaved ? "Saved" : "Save" }),
      $("button", { class: "btn sm", onclick: () => track(o.OPPORTUNITY_ID), text: "Track" })));
}
const empty = (t, d) => $("div", { class: "empty" }, $("b", { text: t }), d);
const head = (eyebrow, title, sub) => [$("div", { class: "eyebrow", text: eyebrow }), $("h2", { text: title }), sub ? $("p", { class: "sub", text: sub }) : null];

// ---------- pages ----------
async function home() {
  const d = await api("opportunities?pageSize=50");
  S.stats = d.stats;
  const featured = [], seen = new Set();
  for (const o of d.items) { if (!seen.has(o.CATEGORY)) { featured.push(o); seen.add(o.CATEGORY); } if (featured.length === 6) break; }
  for (const o of d.items) { if (featured.length >= 6) break; if (!featured.includes(o)) featured.push(o); }
  return [
    $("section", { class: "hero" },
      $("span", { class: "pill" }, $("i"), `${d.stats.open} open opportunities from public sources`),
      $("h1", {}, "Find Opportunities.", $("br"), $("em", { text: "Build Your Future." })),
      $("p", { text: "Your gateway to hackathons, internships, scholarships, jobs, and career opportunities." }),
      $("div", { class: "cta" },
        $("a", { class: "btn primary", href: S.me ? "#/dashboard" : "#/register", text: S.me ? "Open my dashboard" : "Create free account" }),
        $("a", { class: "btn", href: "#/explore", text: "Explore opportunities" }),
        $("a", { class: "btn", href: "#/explore/Scholarships", text: "Find scholarships" })),
      $("div", { class: "metrics" },
        $("div", {}, $("b", { text: d.stats.open }), $("span", { text: "Open opportunities" })),
        $("div", {}, $("b", { text: d.stats.organizations }), $("span", { text: "Organizations" })),
        $("div", {}, $("b", { text: Object.keys(d.stats.byCategory).length }), $("span", { text: "Categories" })),
        $("div", {}, $("b", { text: d.stats.sources.length }), $("span", { text: "Live sources" })))),
    ...head("Categories", "Browse by category", "Every kind of opportunity a student needs, in one place."),
    $("div", { class: "grid g4" }, Object.keys(CATS).map((c) =>
      $("a", { class: "tile", href: `#/explore/${encodeURIComponent(c)}` },
        $("div", { class: "ic", text: CATS[c] }), $("b", { text: c }), $("span", { text: `${d.stats.byCategory[c] || 0} open` })))),
    ...head("Featured", "Closing soon", "Real listings from trusted public sources."),
    $("div", { class: "grid g3" }, featured.map(card)),
    ...head("How it works", "From discovery to application"),
    $("div", { class: "grid g4", style: "margin-top:14px" }, [
      ["1", "Create your profile", "Add your college, degree, skills and goals."],
      ["2", "Get matched", "See opportunities ranked by fit, with eligibility checks."],
      ["3", "Save & track", "Move applications from Interested to Selected."],
      ["4", "Apply officially", "Apply on the organizer's official page."],
    ].map(([n, t, x]) => $("div", { class: "feature" }, $("div", { class: "num", text: n }), $("h4", { text: t }), $("p", { text: x })))),
    $("div", { class: "notice", text: `Sources: ${d.stats.sources.join(" · ")} · plus official links to NSP, AICTE and Buddy4Study.` }),
  ];
}

async function explore(cat) {
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  const st = { q: q.get("q") || "", cat: cat || q.get("cat") || "", mode: q.get("mode") || "", sort: q.get("sort") || "soon", page: +q.get("p") || 1 };
  const go = (patch) => {
    const s = { ...st, ...patch }, p = new URLSearchParams();
    if (s.q) p.set("q", s.q); if (s.mode) p.set("mode", s.mode); if (s.sort !== "soon") p.set("sort", s.sort);
    if (!cat && s.cat) p.set("cat", s.cat); if (s.page > 1) p.set("p", s.page);
    location.hash = `#/explore${cat ? "/" + encodeURIComponent(cat) : ""}${p.toString() ? "?" + p : ""}`;
  };
  const params = new URLSearchParams({ q: st.q, category: st.cat, mode: st.mode, sort: st.sort, page: st.page, pageSize: PAGE });
  const d = await api(`opportunities?${params}`);
  let elig = {};
  if (S.me) { try { elig = (await dashboard()).eligibility; } catch { /* optional */ } }
  const items = d.items.map((o) => ({ ...o, ...(elig[o.OPPORTUNITY_ID] || {}) }));
  const pages = Math.max(1, Math.ceil(d.total / PAGE));
  const input = $("input", { type: "search", placeholder: "Search title, organization, skill, city...", value: st.q, maxlength: "120", "aria-label": "Search" });
  let timer;
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => go({ q: input.value.slice(0, 120), page: 1 }), 400); });
  const sel = (opts, val, key, label) => $("select", { "aria-label": label, onchange: (e) => go({ [key]: e.target.value, page: 1 }) },
    opts.map(([v, t]) => $("option", { value: v, selected: v === val ? "selected" : false, text: t })));
  const out = [
    ...head(cat ? "Category" : "Explore", cat || "Explore opportunities", "Real, open listings with deadlines, eligibility and links to the official source."),
    $("div", { class: "filters" }, input,
      cat ? $("button", { class: "btn", onclick: () => (location.hash = `#/explore/${encodeURIComponent(cat)}`), text: "Clear filters" })
        : sel([["", "All categories"], ...Object.keys(CATS).map((c) => [c, c])], st.cat, "cat", "Category"),
      sel([["", "All modes"], ["Online", "Online"], ["Onsite", "Onsite"], ["Hybrid", "Hybrid"]], st.mode, "mode", "Mode"),
      sel([["soon", "Deadline: soonest"], ["late", "Deadline: latest"]], st.sort, "sort", "Sort")),
    $("div", { class: "count" }, $("b", { text: d.total }), " opportunities found"),
    items.length ? $("div", { class: "grid g2" }, items.map(card)) : empty("No opportunities match", "Try a broader search or remove a filter."),
    pages > 1 ? $("div", { class: "pager" },
      $("button", { class: "btn sm", disabled: st.page <= 1 ? "disabled" : false, onclick: () => go({ page: st.page - 1 }), text: "Previous" }),
      $("span", { text: `Page ${Math.min(st.page, pages)} of ${pages}` }),
      $("button", { class: "btn sm", disabled: st.page >= pages ? "disabled" : false, onclick: () => go({ page: st.page + 1 }), text: "Next" })) : null,
  ];
  if (cat === "Scholarships") {
    out.push(...head("Official sources", "Official scholarship portals"),
      $("div", { class: "grid g3", style: "margin-top:12px" }, PORTALS.map(([n, u]) =>
        $("div", { class: "panel" }, $("b", { text: n }), $("p", { class: "src", text: "Official portal · linked, not copied" }),
          $("a", { class: "btn sm", href: u, target: "_blank", rel: "noopener noreferrer", text: "Visit official site" })))));
  }
  if (st.q) setTimeout(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); });
  return out;
}

async function detail(id) {
  let o;
  try { o = await getOpp(id); } catch { return [empty("Opportunity not found", "It may have closed or been removed by its source.")]; }
  const url = safeUrl(o.APPLY_URL), src = safeUrl(o.SOURCE_URL);
  const tracked = S.apps.some((a) => a.OPPORTUNITY_ID === id);
  const skills = (o.REQUIRED_SKILLS || "").split(",").filter(Boolean);
  let e = null;
  if (S.me) { try { e = (await dashboard()).eligibility[id]; } catch { /* optional */ } }
  return [
    $("a", { class: "btn sm", href: "#/explore", style: "margin-top:20px", text: "Back to explore" }),
    $("section", { class: "banner" },
      $("div", { class: "chips" }, $("span", { class: "chip", text: o.CATEGORY }), sourceChip(o), deadlineChip(o.DEADLINE),
        e ? $("span", { class: "chip neon", text: `${e.match}% match` }) : null),
      $("h1", { text: o.TITLE }), $("p", { text: `${o.ORGANIZATION} · ${o.LOCATION} (${o.MODE})` }),
      $("div", { class: "cta" },
        url ? $("a", { class: "btn primary", href: url, target: "_blank", rel: "noopener noreferrer", text: "Apply on official site" }) : null,
        $("button", { class: "btn", onclick: () => toggleSave(id), text: S.saved.has(id) ? "Saved" : "Save" }),
        $("button", { class: "btn", onclick: () => track(id), disabled: tracked ? "disabled" : false, text: tracked ? "Tracking" : "Track application" }))),
    $("div", { class: "two" },
      $("div", { class: "panel" }, $("h3", { text: "Overview" }),
        $("p", { class: "desc", text: o.DESCRIPTION || "See the official listing for full details." }), facts(o),
        $("h3", { text: "Skills", style: "margin-top:14px" }),
        $("div", { class: "chips" }, skills.length ? skills.map((s) => $("span", { class: "chip neon", text: s })) : $("span", { class: "chip", text: "No specific skills listed" })),
        e && e.reasons.length ? [$("h3", { text: "Why it matches you", style: "margin-top:14px" }), e.reasons.map((r) => $("div", { class: "src", style: "color:var(--green)", text: `✓ ${r}` }))] : null),
      $("div", {},
        $("div", { class: "panel" }, $("h3", { text: "Eligibility" }),
          $("p", { class: "desc", text: o.ELIGIBILITY_TEXT || "See official page" }),
          $("p", { class: "src", text: `Education: ${(o.ELIGIBLE_EDUCATION || "Open").replaceAll(",", ", ")} · Deadline ${fmt(o.DEADLINE)}` }),
          e ? [$("p", { class: "desc", style: `color:${e.eligible ? "var(--neon)" : "#FFC857"}`, text: e.eligible ? "You meet the listed requirements." : "Some requirements are not met yet." }),
            e.checks.map((c) => $("p", { class: "src", text: `${c.passed ? "✓" : "✗"} ${c.label}: ${c.detail}` }))]
            : $("a", { class: "btn sm", href: "#/signin", onclick: () => sessionStorage.setItem("pb_next", location.hash), text: "Sign in to check your eligibility" })),
        $("div", { class: "panel", style: "margin-top:16px" }, $("h3", { text: "Source" }),
          $("p", { class: "src", text: `Listed by ${o.SOURCE_NAME}. PathBridge shows a summary; confirm details on the official page.` }),
          src ? $("a", { class: "btn sm", href: src, target: "_blank", rel: "noopener noreferrer", text: "View original listing" }) : null))),
  ];
}

function authPage(mode) {
  const isReg = mode === "register";
  const err = $("p", { class: "desc", style: "color:#FF7A7A;min-height:1.2em" });
  const name = $("input", { placeholder: "Full name", maxlength: "120", autocomplete: "name" });
  const email = $("input", { type: "email", placeholder: "Email", maxlength: "200", autocomplete: "email", required: "required" });
  const pw = $("input", { type: "password", placeholder: "Password (8+ chars, letters & numbers)", maxlength: "128", autocomplete: isReg ? "new-password" : "current-password", required: "required" });
  const btn = $("button", { class: "btn primary", type: "submit", style: "width:100%", text: isReg ? "Create account" : "Sign in" });
  const form = $("form", { class: "panel", style: "max-width:420px;margin:40px auto;display:grid;gap:12px",
    onsubmit: async (ev) => {
      ev.preventDefault(); btn.disabled = true; err.textContent = "";
      try {
        S.me = await api(`auth?action=${isReg ? "register" : "login"}`, { method: "POST",
          body: isReg ? { name: name.value, email: email.value, password: pw.value } : { email: email.value, password: pw.value } });
        await refreshUser();
        toast(isReg ? "Welcome to PathBridge" : "Signed in");
        const next = sessionStorage.getItem("pb_next"); sessionStorage.removeItem("pb_next");
        location.hash = isReg ? "#/profile" : (next && !next.includes("signin") ? next : "#/dashboard");
      } catch (e) { err.textContent = e.message; btn.disabled = false; }
    } },
    $("h2", { text: isReg ? "Create your free account" : "Welcome back" }),
    isReg ? name : null, email, pw, err, btn,
    $("p", { class: "src", style: "text-align:center" }, isReg ? "Already have an account? " : "New to PathBridge? ",
      $("a", { href: isReg ? "#/signin" : "#/register", style: "color:var(--neon)", text: isReg ? "Sign in" : "Create one" })),
    $("p", { class: "src", style: "text-align:center", text: "Passwords are stored only as salted hashes. Your data is private to your account." }));
  return [form];
}

async function profilePage() {
  if (!S.me) { requireLogin("#/profile"); return []; }
  const p = await api("profile");
  const f = {};
  const field = (key, label, el) => { f[key] = el; return $("label", { class: "src", style: "display:grid;gap:6px" }, label, el); };
  const inp = (key, v, attrs = {}) => { const el = $("input", { maxlength: "200", ...attrs }); el.value = v ?? ""; return el; };
  const select = (key, opts, v) => $("select", {}, opts.map((o) => $("option", { value: o, selected: o === v ? "selected" : false, text: o })));
  const err = $("p", { class: "desc", style: "color:#FF7A7A;min-height:1.2em" });
  const goal = $("textarea", { rows: "3", maxlength: "500" }); goal.value = p.CAREER_GOAL || "";
  const form = $("form", { class: "panel", style: "display:grid;gap:14px;margin-top:16px",
    onsubmit: async (ev) => {
      ev.preventDefault(); err.textContent = "";
      const payload = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value]));
      try { await api("profile", { method: "PUT", body: payload }); S.dash = null; toast("Profile saved"); await refreshUser(); render(); }
      catch (e) { err.textContent = e.message; }
    } },
    $("div", { class: "grid g2" },
      field("FULL_NAME", "Full name *", inp("FULL_NAME", p.FULL_NAME, { maxlength: "120" })),
      field("LOCATION", "City", inp("LOCATION", p.LOCATION, { maxlength: "120" })),
      field("INSTITUTION", "College / institution", inp("INSTITUTION", p.INSTITUTION)),
      field("DEGREE", "Degree", select("DEGREE", DEGREES, p.DEGREE)),
      field("BRANCH", "Branch / major", inp("BRANCH", p.BRANCH || p.FIELD_OF_STUDY, { maxlength: "120" })),
      field("EDUCATION_LEVEL", "Education level", select("EDUCATION_LEVEL", EDU, p.EDUCATION_LEVEL || "Undergraduate")),
      field("EDUCATION_YEAR", "Current year of study", inp("EDUCATION_YEAR", p.EDUCATION_YEAR || 1, { type: "number", min: "1", max: "6" })),
      field("GRADUATION_YEAR", "Graduation year", inp("GRADUATION_YEAR", p.GRADUATION_YEAR || new Date().getFullYear() + 2, { type: "number", min: "2000", max: "2040" })),
      field("CGPA", "CGPA (out of 10)", inp("CGPA", p.CGPA ?? "", { type: "number", min: "0", max: "10", step: "0.01" })),
      field("SKILLS", "Skills (comma separated)", inp("SKILLS", p.SKILLS, { maxlength: "1000", placeholder: "Python, SQL, React" }))),
    field("INTERESTS", "Interests (comma separated)", inp("INTERESTS", p.INTERESTS, { maxlength: "1000", placeholder: "AI, Fintech, Web Development" })),
    field("CAREER_GOAL", "Career goal", goal),
    err, $("button", { class: "btn primary", type: "submit", text: "Save profile" }));
  return [...head("Profile", "Your profile", `Signed in as ${p.EMAIL || S.me.email}. Your profile powers matching and eligibility.`), form];
}

async function dashPage() {
  if (!S.me) { requireLogin("#/dashboard"); return []; }
  const d = await dashboard();
  const st = d.stats;
  const stat = (l, v, h) => $("div", { class: "panel" }, $("div", { class: "src", style: "margin:0", text: l }), $("div", { style: "font-size:2rem;font-weight:800", text: v }), $("div", { class: "src", style: "margin:0", text: h }));
  return [
    $("section", { class: "banner" },
      $("h1", { text: `Welcome back, ${String(d.profile.name || "there").split(" ")[0]}` }),
      $("p", { text: [d.profile.institution, d.profile.goal].filter(Boolean).join(" · ") || "Complete your profile to unlock better matches." }),
      $("p", { class: "src", text: `Profile ${d.profile.completion}% complete` }),
      d.profile.completion < 80 ? $("a", { class: "btn sm", href: "#/profile", style: "margin-top:10px", text: "Complete your profile" }) : null),
    $("div", { class: "grid g4" },
      stat("Matches for you", st.matches, `of ${st.open} open`), stat("Closing this week", st.closingThisWeek, "eligible matches"),
      stat("Saved", st.saved, "on your shortlist"), stat("Applications", st.applications, `${st.byStatus.Interview} in interview`)),
    $("div", { class: "two", style: "margin-top:20px" },
      $("div", {}, ...head("For you", "Recommended for you", "Ranked by your skills, interests, education and goals."),
        d.recommended.length ? $("div", { class: "grid g2" }, d.recommended.map(card)) : empty("No matches yet", "Add skills and interests to your profile.")),
      $("div", {}, ...head("Deadlines", "Upcoming deadlines"),
        $("div", { class: "panel" }, d.deadlines.length ? d.deadlines.map((o) =>
          $("a", { href: `#/opportunity/${encodeURIComponent(o.OPPORTUNITY_ID)}`, style: "display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)" },
            $("span", { class: "desc", text: o.TITLE.slice(0, 50) }), deadlineChip(o.DEADLINE))) : $("p", { class: "src", text: "No upcoming deadlines." })),
        ...head("Tracker", "Application progress"),
        $("div", { class: "panel" }, STATUSES.map((s) => $("div", { class: "facts", style: "grid-template-columns:1fr auto" }, $("div", { text: s }), $("b", { text: st.byStatus[s] }))),
          $("a", { class: "btn sm", href: "#/tracker", style: "margin-top:10px", text: "Open tracker" })))),
  ];
}

async function trackerPage() {
  if (!S.me) { requireLogin("#/tracker"); return []; }
  const ids = [...new Set([...S.saved, ...S.apps.map((a) => a.OPPORTUNITY_ID)])];
  const opps = Object.fromEntries((await Promise.all(ids.map((id) => getOpp(id).catch(() => null)))).filter(Boolean).map((o) => [o.OPPORTUNITY_ID, o]));
  const update = async (a, patch) => {
    try { await api("applications", { method: "PATCH", body: { applicationId: a.APPLICATION_ID, status: patch.status ?? a.STATUS, notes: patch.notes ?? a.NOTES } });
      S.apps = await api("applications"); S.dash = null; toast("Application updated"); render(); } catch (e) { toast(e.message); }
  };
  const out = [...head("Tracker", "Saved & applications", "Saved to your account - available on any device you sign in from."),
    $("h3", { text: `Saved (${S.saved.size})` }),
    S.saved.size ? $("div", { class: "grid g2" }, [...S.saved].map((id) => opps[id]).filter(Boolean).map(card)) : empty("Nothing saved yet", "Click Save on any opportunity."),
    $("h3", { text: "Application pipeline", style: "margin-top:28px" })];
  if (!S.apps.length) { out.push(empty("No applications tracked", "Click Track on any opportunity.")); return out; }
  out.push($("div", { class: "kan" }, STATUSES.map((st) => {
    const group = S.apps.filter((a) => a.STATUS === st);
    return $("div", {}, $("div", { class: "col-h" }, $("span", { text: st }), $("span", { text: group.length })),
      group.map((a) => {
        const o = opps[a.OPPORTUNITY_ID] || { TITLE: "Listing closed", DEADLINE: new Date().toISOString().slice(0, 10) };
        const notes = $("textarea", { rows: "2", maxlength: "500", placeholder: "Notes", "aria-label": "Notes" });
        notes.value = a.NOTES || "";
        notes.addEventListener("change", () => update(a, { notes: notes.value.slice(0, 500) }));
        return $("div", { class: "card", style: "margin-bottom:10px" },
          $("a", { class: "t", href: `#/opportunity/${encodeURIComponent(a.OPPORTUNITY_ID)}`, text: o.TITLE }),
          $("div", { class: "chips" }, deadlineChip(o.DEADLINE)),
          $("select", { "aria-label": "Status", onchange: (e) => update(a, { status: e.target.value }) },
            STATUSES.map((x) => $("option", { value: x, selected: x === st ? "selected" : false, text: x }))),
          notes,
          $("button", { class: "btn sm", style: "margin-top:8px", text: "Remove", onclick: async () => {
            try { await api("applications", { method: "DELETE", body: { applicationId: a.APPLICATION_ID } });
              S.apps = await api("applications"); S.dash = null; render(); } catch (e) { toast(e.message); } } }));
      }));
  })));
  return out;
}

// ---------- nav & router ----------
function renderNav() {
  const slot = document.getElementById("navauth");
  if (!slot) return;
  slot.replaceChildren(...(S.me
    ? [$("a", { class: "btn sm", href: "#/dashboard", text: "Dashboard" }), $("a", { class: "btn sm", href: "#/profile", text: "Profile" }),
      $("button", { class: "btn sm", text: "Sign out", onclick: async () => { await api("auth?action=logout", { method: "POST" }).catch(() => {}); await refreshUser(); toast("Signed out"); location.hash = "#/"; } })]
    : [$("a", { class: "btn sm", href: "#/signin", text: "Sign in" }), $("a", { class: "btn primary sm", href: "#/register", text: "Get started" })]));
}

let seq = 0;
async function render() {
  const my = ++seq;
  const app = document.getElementById("app");
  const path = decodeURIComponent((location.hash.replace(/^#/, "") || "/").split("?")[0]);
  const [p0, p1] = path.split("/").filter(Boolean);
  try {
    const view = !p0 ? await home()
      : p0 === "explore" ? await explore(p1 && CATS[p1] ? p1 : "")
        : p0 === "opportunity" ? await detail(p1)
          : p0 === "signin" ? authPage("signin")
            : p0 === "register" ? authPage("register")
              : p0 === "profile" ? await profilePage()
                : p0 === "dashboard" ? await dashPage()
                  : p0 === "tracker" ? await trackerPage() : await home();
    if (my === seq) app.replaceChildren(...[view].flat().filter(Boolean));
  } catch (e) {
    if (my === seq) app.replaceChildren(empty("Couldn't load this page", e.message || "Please try again."));
  }
  document.querySelectorAll("#navlinks a").forEach((a) => a.classList.toggle("on", location.hash.startsWith(a.getAttribute("href"))));
}

window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
refreshUser().finally(render);
