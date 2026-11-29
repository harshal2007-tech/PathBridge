// PathBridge web client. Talks only to its own /api (same origin). All data is rendered with textContent.
"use strict";

// Discover categories (display name -> icon). Certifications maps to stored "Courses and Certifications";
// Tech Opportunities is a cross-category view of technology listings computed by the API.
const CATS = {
  Scholarships: "award", Internships: "briefcase", Jobs: "building", Hackathons: "code", Events: "calendar",
  Certifications: "cert", Competitions: "trophy", "Tech Opportunities": "cpu",
};
const PRIMARY_CATS = ["Scholarships", "Internships", "Jobs", "Hackathons", "Events"];
const CAT_ALIAS = { "Courses and Certifications": "Certifications" };
const ICONS = {
  award: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.2 13.9 7 22l5-3 5 3-1.2-8.1",
  briefcase: "M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18",
  building: "M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4",
  code: "M16 18l6-6-6-6M8 6l-6 6 6 6",
  calendar: "M3 5h18v16H3zM16 3v4M8 3v4M3 10h18",
  cert: "M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5zM9 12l2 2 4-4",
  trophy: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3",
  cpu: "M6 6h12v12H6zM9 9h6v6H9zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4",
  grid: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3",
  kanban: "M3 3h18v18H3zM8 7v10M12 7v6M16 7v8",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  applied: "M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  sliders: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  layers: "M12 2 2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  pin: "M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  filter: "M3 4h18l-7 8v6l-4 2v-8z",
};
/** Visual status from the deadline: Closing Soon (7 days or less), Upcoming (events/hackathons further out), else Open. */
function statusPill(o) {
  const n = daysLeft(o.DEADLINE);
  const [cls, txt] = n <= 7 ? ["closing", "Closing Soon"] : (["Events", "Hackathons"].includes(o.CATEGORY) && n > 30) ? ["upcoming", "Upcoming"] : ["open", "Open"];
  return $("span", { class: `pill-status ${cls}`, text: txt });
}
const metaItem = (ic, text) => $("span", { class: "meta-item" }, icon(ic), $("span", { text }));
const SVGNS = "http://www.w3.org/2000/svg";
function icon(name, cls = "i") {
  const svg = document.createElementNS(SVGNS, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", class: cls, "aria-hidden": "true" })) svg.setAttribute(k, v);
  const p = document.createElementNS(SVGNS, "path"); p.setAttribute("d", ICONS[name] || ICONS.layers); svg.append(p);
  return svg;
}
const catName = (c) => CAT_ALIAS[c] || c;
const catIcon = (c) => $("div", { class: "ic" }, icon(CATS[catName(c)] || "layers"));
const catCount = (stats, c) => c === "Tech Opportunities" ? (stats.tech || 0) : c === "Certifications" ? (stats.byCategory["Courses and Certifications"] || 0) : (stats.byCategory[c] || 0);
/** PathBridge mark: a bridge arch spanning two pillars, on the brand neon tile. */
function logoMark(cls = "logo") {
  const wrap = $("span", { class: cls });
  const svg = document.createElementNS(SVGNS, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 32 32", fill: "none", stroke: "currentColor", "stroke-width": "2.6", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
  for (const d of ["M4 23h24", "M8 23v-6", "M24 23v-6", "M16 23v-9", "M4 17c4-8 20-8 24 0"]) { const p = document.createElementNS(SVGNS, "path"); p.setAttribute("d", d); svg.append(p); }
  wrap.append(svg); return wrap;
}
const brand = (cls = "brand") => $("a", { class: cls, href: "#/" }, logoMark(), $("span", { class: "wordmark" }, "Path", $("em", { text: "Bridge" })));
const STATUSES = ["Saved", "Applied", "In Progress", "Interview", "Accepted", "Rejected", "Expired"];
const EDU = ["High School", "Undergraduate", "Postgraduate", "Graduate"];
const DEGREES = ["B.Tech / B.E.", "B.Sc", "BCA", "B.Com", "BBA", "B.A.", "M.Tech / M.E.", "M.Sc", "MCA", "MBA", "Diploma", "Class 11-12", "Other"];
const ORG_CATS = ["Scholarships", "Internships", "Jobs", "Hackathons", "Events", "Competitions", "Fellowships", "Research Opportunities"];
const PORTALS = [
  ["National Scholarship Portal (Govt. of India)", "https://scholarships.gov.in/"],
  ["AICTE Scholarships & Schemes", "https://www.aicte-india.org/schemes/students-development-schemes"],
  ["Buddy4Study", "https://www.buddy4study.com/scholarships"],
];
const PAGE = 12;
const S = { me: null, tracker: [], dash: null, cache: new Map(), avatarV: null, recovery: null };

// ---------- helpers ----------
const $ = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
};
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === "https:" ? x.href : null; } catch { return null; } };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const today = () => new Date().toISOString().slice(0, 10);
const daysLeft = (d) => Math.ceil((new Date(d + "T23:59:59") - new Date()) / 86400000);
const fmt = (d) => d ? new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-";
const slug = (s) => String(s).toLowerCase().replace(/\s+/g, "-");
const badge = (s) => $("span", { class: `badge s-${slug(s)}`, text: s });
const isUser = () => S.me?.role === "user";
const isOrg = () => S.me?.role === "organization";
function toast(msg, err = false) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const t = $("div", { class: `toast${err ? " err" : ""}`, text: msg, role: err ? "alert" : "status" });
  document.body.append(t); setTimeout(() => t.remove(), 2600);
}
const empty = (t, d, action) => $("div", { class: "empty" }, $("b", { text: t }), d, action ? $("div", { class: "mt" }, action) : null);
const head = (eyebrow, title, sub) => [$("div", { class: "eyebrow", text: eyebrow }), $("h2", { text: title }), sub ? $("p", { class: "sub", text: sub }) : null];
const field = (label, el, hint) => $("label", { class: "field" }, label, el, hint ? $("span", { class: "src", text: hint }) : null);
function input(value, attrs = {}) { const el = $("input", { maxlength: "200", ...attrs }); el.value = value ?? ""; return el; }
function select(opts, value, attrs = {}) {
  return $("select", attrs, opts.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return $("option", { value: v, selected: String(v) === String(value) ? "selected" : false, text: t }); }));
}
function textarea(value, attrs = {}) { const el = $("textarea", { rows: "3", ...attrs }); el.value = value ?? ""; return el; }
const loadingEl = (t = "Loading...") => $("div", { class: "loading", text: t });

async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method, credentials: "same-origin",
      headers: method === "GET" ? {} : { "Content-Type": "application/json", "X-Requested-With": "PathBridge" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new Error("Network error. Check your connection and try again."); }
  let j;
  try { j = await res.json(); } catch { j = { ok: false, error: res.status === 413 ? "File is too large." : "Unexpected server response." }; }
  if (res.status === 401 && S.me) { S.me = null; S.tracker = []; S.dash = null; renderChrome(); }
  if (!j.ok) throw Object.assign(new Error(j.error || "Request failed"), { status: res.status });
  return j.data;
}

/** Submit-button wrapper: disables while pending and shows errors inline. */
function busy(btn, errEl, fn) {
  return async (ev) => {
    ev?.preventDefault();
    if (btn.disabled) return;
    const label = btn.textContent; btn.disabled = true; btn.textContent = "Please wait...";
    if (errEl) errEl.textContent = "";
    try { await fn(); } catch (e) { if (errEl) errEl.textContent = e.message; else toast(e.message, true); }
    finally { btn.disabled = false; btn.textContent = label; }
  };
}

async function refreshUser() {
  try { const me = await api("auth?action=me"); S.me = me.signedIn ? me : null; } catch { S.me = null; }
  S.dash = null;
  S.tracker = isUser() ? await api("tracker").catch(() => []) : [];
  renderChrome();
}
async function reloadTracker() { S.tracker = await api("tracker"); S.dash = null; }
const trackedFor = (id) => S.tracker.find((t) => t.OPPORTUNITY_ID === id);
function requireLogin(next) { sessionStorage.setItem("pb_next", next || location.hash); location.hash = "#/signin"; }

async function saveOpp(id, btn) {
  if (!S.me) return requireLogin();
  if (!isUser()) return toast("Only student accounts can save opportunities.", true);
  const t = trackedFor(id);
  if (btn) btn.disabled = true;
  try {
    if (t && t.STATUS === "Saved") { await api("tracker", { method: "DELETE", body: { applicationId: t.APPLICATION_ID } }); toast("Removed from saved"); }
    else if (t) { toast(`Already in your tracker (${t.STATUS})`); return; }
    else { await api("tracker", { method: "POST", body: { opportunityId: id, action: "save" } }); toast("Saved - view it in Saved Opportunities"); }
    await reloadTracker(); render();
  } catch (e) { toast(e.message, true); } finally { if (btn) btn.disabled = false; }
}
async function markApplied(id) {
  try { await api("tracker", { method: "POST", body: { opportunityId: id, action: "applied" } }); await reloadTracker(); toast("Marked as Applied - tracked in My Tracker"); render(); }
  catch (e) { toast(e.message, true); }
}
/** Apply: open the official site in a new tab, then ask (never assume) whether the student actually applied. */
function applyButton(o, cls = "btn primary sm") {
  const url = safeUrl(o.APPLY_URL);
  if (!url) return $("button", { class: cls.replace("primary", ""), disabled: "disabled", title: "No official application link is available", text: "Link unavailable" });
  return $("a", { class: cls, href: url, target: "_blank", rel: "noopener noreferrer", text: "Apply now",
    onclick: () => { if (isUser()) setTimeout(() => confirmApplied(o), 400); } });
}
function confirmApplied(o) {
  const t = trackedFor(o.OPPORTUNITY_ID);
  if (t && t.APPLIED_AT) return;
  const dlg = $("dialog", {},
    $("h3", { text: "Did you submit your application?" }),
    $("p", { text: `We opened the official page for "${o.TITLE}" in a new tab. PathBridge only marks it Applied when you confirm.` }),
    $("div", { class: "row" },
      $("button", { class: "btn primary", text: "Yes, mark as Applied", onclick: async () => { dlg.close(); await markApplied(o.OPPORTUNITY_ID); } }),
      !t ? $("button", { class: "btn", text: "Not yet - save it", onclick: async () => { dlg.close(); await saveOpp(o.OPPORTUNITY_ID); } }) : null,
      $("button", { class: "btn", text: "Close", onclick: () => dlg.close() })));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg); dlg.showModal();
}
async function getOpp(id) {
  if (S.cache.has(id)) return S.cache.get(id);
  const o = await api(`opportunities?id=${encodeURIComponent(id)}`);
  S.cache.set(id, o); return o;
}
async function dashboard() { if (!S.dash) S.dash = await api("dashboard"); if (S.dash.profile.avatarVersion) S.avatarV = S.dash.profile.avatarVersion; return S.dash; }

function deadlineChip(d) {
  const n = daysLeft(d);
  if (n < 0) return $("span", { class: "chip", text: "Closed" });
  if (n <= 7) return $("span", { class: "chip warn", text: n === 0 ? "Closes today" : `${n}d left` });
  return $("span", { class: "chip", text: `Due ${fmt(d)}` });
}
function avatarEl(name, version, kind = "avatar", cls = "avatar") {
  if (version) return $("img", { class: cls, src: `/api/files?kind=${kind}&v=${encodeURIComponent(version)}`, alt: `${name} picture` });
  return $("div", { class: cls, text: String(name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() });
}

function card(o) {
  S.cache.set(o.OPPORTUNITY_ID, o);
  const t = trackedFor(o.OPPORTUNITY_ID);
  const url = safeUrl(o.APPLY_URL);
  const saveBtn = $("button", { class: "btn sm", text: t ? (t.STATUS === "Saved" ? "Saved ✓" : t.STATUS) : "Save" });
  saveBtn.addEventListener("click", () => saveOpp(o.OPPORTUNITY_ID, saveBtn));
  return $("article", { class: "card" },
    $("div", { class: "head" }, catIcon(o.CATEGORY),
      $("div", { class: "grow" }, $("span", { class: "cat-badge", text: catName(o.CATEGORY) }), $("div", { class: "t", text: o.TITLE }), $("div", { class: "o", text: o.ORGANIZATION })),
      o.match != null ? $("div", { class: "match" }, $("b", { text: `${o.match}%` }), $("span", { text: "match" })) : statusPill(o)),
    o.match != null ? $("div", { class: "row" }, statusPill(o)) : null,
    $("div", { class: "meta" },
      metaItem("clock", daysLeft(o.DEADLINE) <= 7 ? `${fmt(o.DEADLINE)} · ${daysLeft(o.DEADLINE) <= 0 ? "today" : daysLeft(o.DEADLINE) + "d left"}` : fmt(o.DEADLINE)),
      metaItem("pin", o.LOCATION || o.MODE || "See listing")),
    o.STIPEND ? $("div", { class: "benefit" }, icon("award"), $("span", { text: String(o.STIPEND).slice(0, 70) })) : null,
    $("div", { class: "chips" }, $("span", { class: "chip", text: o.MODE || "Online" }),
      o.eligible === true ? $("span", { class: "chip neon", text: "Eligible" }) : null,
      t ? badge(t.STATUS) : null),
    o.DESCRIPTION ? $("div", { class: "desc", text: o.DESCRIPTION.slice(0, 160) + (o.DESCRIPTION.length > 160 ? "..." : "") }) : null,
    $("div", { class: "facts" },
      $("div", {}, "Eligibility: ", $("b", { text: String(o.ELIGIBILITY_TEXT || o.ELIGIBLE_EDUCATION || "See official page").slice(0, 60) }))),
    (o.reasons || []).slice(0, 2).map((r) => $("div", { class: "src ok-text", text: `✓ ${r}` })),
    $("div", { class: "official", text: url ? `Official website: ${host(url)} · via ${o.SOURCE_NAME}` : `Official link unavailable · via ${o.SOURCE_NAME}` }),
    $("div", { class: "actions" },
      $("a", { class: "btn sm", href: `#/opportunity/${encodeURIComponent(o.OPPORTUNITY_ID)}`, text: "Details" }),
      isOrg() ? null : saveBtn, applyButton(o)));
}

// ---------- public pages ----------
async function home() {
  const d = await api("opportunities?pageSize=50");
  const featured = [], seen = new Set();
  for (const o of d.items) { if (!seen.has(o.CATEGORY)) { featured.push(o); seen.add(o.CATEGORY); } if (featured.length === 6) break; }
  for (const o of d.items) { if (featured.length >= 6) break; if (!featured.includes(o)) featured.push(o); }
  const dest = isOrg() ? "#/org" : S.me ? "#/dashboard" : "#/register";
  return [
    $("section", { class: "hero" },
      $("span", { class: "pill" }, $("i"), `${d.stats.open} open opportunities from public sources`),
      $("h1", {}, "Find Opportunities.", $("br"), $("em", { text: "Build Your Future." })),
      $("p", { text: "Your gateway to hackathons, internships, scholarships, jobs, and career opportunities." }),
      $("div", { class: "cta" },
        $("a", { class: "btn primary", href: dest, text: S.me ? "Open my dashboard" : "Create free account" }),
        $("a", { class: "btn", href: "#/explore", text: "Explore opportunities" }),
        S.me ? null : $("a", { class: "btn", href: "#/register?type=organization", text: "List your opportunity" })),
      $("div", { class: "metrics" },
        $("div", {}, $("b", { text: d.stats.open }), $("span", { text: "Open opportunities" })),
        $("div", {}, $("b", { text: d.stats.organizations }), $("span", { text: "Organizations" })),
        $("div", {}, $("b", { text: Object.keys(d.stats.byCategory).length }), $("span", { text: "Active categories" })),
        $("div", {}, $("b", { text: d.stats.sources.length }), $("span", { text: "Live sources" })))),
    ...head("Categories", "Browse by category", "Every kind of opportunity a student needs, in one place."),
    $("div", { class: "grid g4" }, Object.keys(CATS).map((c) =>
      $("a", { class: "tile", href: `#/explore/${encodeURIComponent(c)}` },
        $("div", { class: "ic" }, icon(CATS[c])), $("b", { text: c }), $("span", { text: `${catCount(d.stats, c)} open` })))),
    ...head("Featured", "Closing soon", "Real listings from trusted public sources."),
    $("div", { class: "grid g3" }, featured.map(card)),
    ...head("How it works", "From discovery to application"),
    $("div", { class: "grid g4 mt" }, [
      ["1", "Create your profile", "Add your college, branch, skills and goals."],
      ["2", "Get matched", "See opportunities ranked by fit, with eligibility checks."],
      ["3", "Apply officially", "Apply on the organizer's official website."],
      ["4", "Track progress", "Move from Saved to Applied, Interview and Accepted."],
    ].map(([n, t, x]) => $("div", { class: "feature" }, $("div", { class: "num", text: n }), $("h4", { text: t }), $("p", { text: x })))),
    $("div", { class: "notice", text: `Sources: ${d.stats.sources.join(" · ")} · plus official links to NSP, AICTE and Buddy4Study.` }),
  ];
}

/** Category navigation shown at the top of Discover: 5 primary categories, then 3 more. */
function catNav(stats, active) {
  const item = (c) => $("a", { class: `cat-tab${c === active ? " on" : ""}`, href: `#/explore/${encodeURIComponent(c)}`, "aria-current": c === active ? "page" : false },
    icon(CATS[c]), $("span", { class: "cat-label", text: c }), $("span", { class: "cat-count", text: catCount(stats, c) }));
  return $("nav", { class: "catnav", "aria-label": "Opportunity categories" },
    $("div", { class: "cat-row" },
      $("a", { class: `cat-tab all${!active ? " on" : ""}`, href: "#/explore", "aria-current": !active ? "page" : false }, icon("layers"), $("span", { class: "cat-label", text: "All" }), $("span", { class: "cat-count", text: stats.open })),
      PRIMARY_CATS.map(item)),
    $("div", { class: "cat-more" }, $("span", { class: "cat-more-label", text: "More categories" }),
      Object.keys(CATS).filter((c) => !PRIMARY_CATS.includes(c)).map(item)));
}

async function explore(cat) {
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  const st = { q: q.get("q") || "", cat: cat || q.get("cat") || "", mode: q.get("mode") || "", loc: q.get("loc") || "",
    edu: q.get("edu") || "", dl: q.get("dl") || "", sort: q.get("sort") || "soon", page: +q.get("p") || 1 };
  const go = (patch) => {
    const s = { ...st, ...patch }, p = new URLSearchParams();
    for (const k of ["q", "mode", "loc", "edu", "dl"]) if (s[k]) p.set(k, s[k]);
    if (s.sort !== "soon") p.set("sort", s.sort);
    if (!cat && s.cat) p.set("cat", s.cat); if (s.page > 1) p.set("p", s.page);
    location.hash = `#/explore${cat ? "/" + encodeURIComponent(cat) : ""}${p.toString() ? "?" + p : ""}`;
  };
  const params = new URLSearchParams({ q: st.q, category: st.cat, mode: st.mode, location: st.loc, education: st.edu, deadline: st.dl, sort: st.sort, page: st.page, pageSize: PAGE });
  const d = await api(`opportunities?${params}`);
  let elig = {};
  if (isUser()) { try { elig = (await dashboard()).eligibility; } catch { /* optional */ } }
  const items = d.items.map((o) => ({ ...o, ...(elig[o.OPPORTUNITY_ID] || {}) }));
  const pages = Math.max(1, Math.ceil(d.total / PAGE));
  const debounce = (el, key) => { let tm; el.addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(() => go({ [key]: el.value.slice(0, 120), page: 1 }), 450); }); return el; };
  const search = debounce(input(st.q, { type: "search", placeholder: "Search title, organization, skill...", maxlength: "120", "aria-label": "Search", id: "f-q" }), "q");
  const loc = debounce(input(st.loc, { placeholder: "Location (e.g. Pune, Online)", maxlength: "60", "aria-label": "Location", id: "f-loc" }), "loc");
  const sel = (opts, val, key, label) => select(opts, val, { "aria-label": label, onchange: (e) => go({ [key]: e.target.value, page: 1 }) });
  const out = [
    catNav(d.stats, cat || st.cat),
    ...head(cat ? "Category" : "Discover", cat || "Discover opportunities", "Real, open listings with deadlines, eligibility and links to the official website."),
    $("div", { class: "searchbar" }, icon("search", "i search-ic"), search),
    $("div", { class: "filters f7 fpanel" }, $("span", { class: "flabel" }, icon("filter"), "Filters"),
      cat ? $("a", { class: "btn", href: "#/explore", text: "All categories" }) : sel([["", "All categories"], ...Object.keys(CATS)], st.cat, "cat", "Category"),
      loc,
      sel([["", "Any eligibility"], ...EDU.map((e) => [e, `Open to ${e}`])], st.edu, "edu", "Eligibility"),
      sel([["", "Any deadline"], ["7", "Closing in 7 days"], ["30", "Within 30 days"], ["90", "Within 90 days"]], st.dl, "dl", "Deadline"),
      sel([["", "All modes"], "Online", "Onsite", "Hybrid"], st.mode, "mode", "Mode"),
      sel([["soon", "Deadline: soonest"], ["late", "Deadline: latest"], ["new", "Recently added"]], st.sort, "sort", "Sort")),
    $("div", { class: "row between" }, $("div", { class: "count" }, $("b", { text: d.total }), " opportunities found"),
      (st.q || st.loc || st.edu || st.dl || st.mode || (!cat && st.cat)) ? $("a", { class: "btn sm", href: `#/explore${cat ? "/" + encodeURIComponent(cat) : ""}`, text: "Clear filters" }) : null),
    items.length ? $("div", { class: "grid g2" }, items.map(card))
      : empty("No open opportunities match", cat && !catCount(d.stats, cat) ? `There are no verified open ${cat.toLowerCase()} right now. We only list real opportunities from trusted sources - check back soon.` : "Try a broader search or remove a filter."),
    pages > 1 ? $("div", { class: "pager" },
      $("button", { class: "btn sm", disabled: st.page <= 1 ? "disabled" : false, onclick: () => go({ page: st.page - 1 }), text: "Previous" }),
      $("span", { text: `Page ${Math.min(st.page, pages)} of ${pages}` }),
      $("button", { class: "btn sm", disabled: st.page >= pages ? "disabled" : false, onclick: () => go({ page: st.page + 1 }), text: "Next" })) : null,
  ];
  if (cat === "Scholarships") {
    out.push(...head("Official sources", "Official scholarship portals"),
      $("div", { class: "grid g3 mt" }, PORTALS.map(([n, u]) =>
        $("div", { class: "panel" }, $("b", { text: n }), $("p", { class: "src", text: `Official website: ${host(u)}` }),
          $("a", { class: "btn sm mt", href: u, target: "_blank", rel: "noopener noreferrer", text: "Visit official site" })))));
  }
  const focusId = sessionStorage.getItem("pb_focus");
  if (focusId) setTimeout(() => { const el = document.getElementById(focusId); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } sessionStorage.removeItem("pb_focus"); });
  [search, loc].forEach((el) => el.addEventListener("input", () => sessionStorage.setItem("pb_focus", el.id)));
  return out;
}

async function detail(id) {
  let o;
  try { o = await getOpp(id); } catch { return [empty("Opportunity not found", "It may have closed or been removed by its source.", $("a", { class: "btn sm", href: "#/explore", text: "Back to Discover" }))]; }
  const url = safeUrl(o.APPLY_URL), src = safeUrl(o.SOURCE_URL);
  const t = trackedFor(id);
  const skills = (o.REQUIRED_SKILLS || "").split(",").filter(Boolean);
  let e = null;
  if (isUser()) { try { e = (await dashboard()).eligibility[id]; } catch { /* optional */ } }
  const saveBtn = $("button", { class: "btn", text: t ? (t.STATUS === "Saved" ? "Saved ✓ (remove)" : `In tracker: ${t.STATUS}`) : "Save" });
  saveBtn.addEventListener("click", () => saveOpp(id, saveBtn));
  return [
    $("a", { class: "btn sm mt", href: "#/explore", text: "Back to Discover" }),
    $("section", { class: "banner" },
      $("div", { class: "chips" }, $("span", { class: "chip", text: o.CATEGORY }), $("span", { class: "chip neon", text: `Listed on ${o.SOURCE_NAME}` }), deadlineChip(o.DEADLINE),
        e ? $("span", { class: "chip neon", text: `${e.match}% match` }) : null, t ? badge(t.STATUS) : null),
      $("h1", { text: o.TITLE }), $("p", { text: `${o.ORGANIZATION} · ${o.LOCATION} (${o.MODE})` }),
      $("div", { class: "cta" }, applyButton(o, "btn primary"),
        isOrg() ? null : saveBtn,
        isUser() && !(t && t.APPLIED_AT) ? $("button", { class: "btn", text: "I already applied", onclick: () => markApplied(id) }) : null),
      url ? $("p", { class: "src", text: `Official website: ${host(url)} - opens in a new tab.` }) : $("p", { class: "alert", text: "The organizer has not published an official application link. Check the source listing below." })),
    $("div", { class: "two" },
      $("div", { class: "panel" }, $("h3", { text: "Overview" }),
        $("p", { class: "desc", text: o.DESCRIPTION || "See the official listing for full details." }),
        $("div", { class: "facts" },
          [["Reward / pay", o.STIPEND], ["Team size", o.TEAM_SIZE], ["Mode", o.MODE], ["Location", o.LOCATION], ["Deadline", fmt(o.DEADLINE)], ["Themes", (o.THEMES || o.TAGS || "").replaceAll(",", ", ")]]
            .filter(([, v]) => v).map(([k, v]) => $("div", {}, `${k}: `, $("b", { text: String(v).slice(0, 80) })))),
        $("h3", { class: "mt", text: "Skills" }),
        $("div", { class: "chips" }, skills.length ? skills.map((s) => $("span", { class: "chip neon", text: s })) : $("span", { class: "chip", text: "No specific skills listed" })),
        e && e.reasons.length ? [$("h3", { class: "mt", text: "Why it matches you" }), e.reasons.map((r) => $("div", { class: "src ok-text", text: `✓ ${r}` }))] : null),
      $("div", {},
        $("div", { class: "panel" }, $("h3", { text: "Eligibility" }),
          $("p", { class: "desc", text: o.ELIGIBILITY_TEXT || "See official page" }),
          $("p", { class: "src", text: `Education: ${(o.ELIGIBLE_EDUCATION || "Open").replaceAll(",", ", ")}` }),
          e ? [$("p", { class: `desc ${e.eligible ? "ok-text" : "warn-text"}`, text: e.eligible ? "You meet the listed requirements." : "Some requirements are not met yet." }),
            e.checks.map((c) => $("p", { class: "src", text: `${c.passed ? "✓" : "✗"} ${c.label}: ${c.detail}` }))]
            : !S.me ? $("a", { class: "btn sm mt", href: "#/signin", onclick: () => sessionStorage.setItem("pb_next", location.hash), text: "Sign in to check your eligibility" }) : null),
        $("div", { class: "panel mt" }, $("h3", { text: "Source" }),
          $("p", { class: "src", text: `Listed by ${o.SOURCE_NAME}. PathBridge shows a summary; always confirm details on the official page.` }),
          src ? $("a", { class: "btn sm mt", href: src, target: "_blank", rel: "noopener noreferrer", text: "View original listing" }) : null))),
  ];
}

function about() {
  return [
    $("section", { class: "banner" }, $("div", { class: "eyebrow", text: "About PathBridge" }),
      $("h1", { text: "A bridge between students and opportunities." }),
      $("p", { text: "Discover Opportunities. Unlock Your Potential." })),
    $("div", { class: "grid g2" },
      $("div", { class: "panel prose" }, $("h3", { text: "What PathBridge is" }),
        $("p", { text: "PathBridge brings scholarships, internships, jobs, fellowships, hackathons, competitions, events and research opportunities into one place, so students spend less time searching and more time applying." }),
        $("h3", { text: "The problem we solve" }),
        $("p", { text: "Opportunities are scattered across dozens of portals, social posts and college notice boards. Students miss deadlines, apply to things they are not eligible for, and lose track of where they applied." })),
      $("div", { class: "panel prose" }, $("h3", { text: "How students discover opportunities" }),
        $("p", { text: "We collect listings from trusted public sources that allow it, check that links work and deadlines are open, and show the source on every card. Your profile powers explainable match scores and eligibility checks." }),
        $("h3", { text: "How students track applications" }),
        $("p", { text: "Save any opportunity, apply on the official website, then confirm when you have applied. My Tracker keeps every status - Saved, Applied, In Progress, Interview, Accepted, Rejected, Expired - in your private account." })),
      $("div", { class: "panel prose" }, $("h3", { text: "How organizations connect with students" }),
        $("p", { text: "Colleges, companies and foundations create an organization account, submit opportunities with their official application link, and contact our team. Every submission is reviewed before it is published." })),
      $("div", { class: "panel prose" }, $("h3", { text: "Mission & vision" }),
        $("p", { text: "Mission: make every legitimate opportunity discoverable, understandable and trackable for every student." }),
        $("p", { text: "Vision: no student misses an opportunity because they did not know it existed." }))),
    $("div", { class: "row mt" }, $("a", { class: "btn primary", href: "#/explore", text: "Discover opportunities" }), $("a", { class: "btn", href: "#/contact", text: "Contact us" })),
  ];
}

function contactForm({ org = null, title = "Contact us", sub = "Questions, feedback or partnership requests - our team reads every message." } = {}) {
  const name = input(org?.NAME || S.me?.name || "", { maxlength: "160", autocomplete: "organization" });
  const email = input(org?.EMAIL || S.me?.email || "", { type: "email", maxlength: "200", required: "required" });
  const subject = input("", { maxlength: "150", required: "required" });
  const message = textarea("", { rows: "5", maxlength: "4000", required: "required" });
  const details = textarea("", { rows: "3", maxlength: "2000", placeholder: "Event / opportunity name, dates, link (optional)" });
  const err = $("p", { class: "err-text" }), done = $("div");
  const btn = $("button", { class: "btn primary", type: "submit", text: "Send message" });
  const form = $("form", { class: "panel form" },
    $("div", { class: "grid g2" }, field(isOrg() ? "Organization name" : "Your name", name), field("Contact email *", email)),
    field("Subject *", subject), field("Message *", message), field("Event / opportunity details", details), err, btn, done);
  form.addEventListener("submit", busy(btn, err, async () => {
    const r = await api("contact", { method: "POST", body: { name: name.value, email: email.value, subject: subject.value, message: message.value, details: details.value } });
    subject.value = ""; message.value = ""; details.value = "";
    done.replaceChildren($("div", { class: "alert good", text: `Message sent (reference ${r.messageId}). The PathBridge team will reply to ${email.value}.` }));
    toast("Message sent to the PathBridge team");
    if (isOrg()) setTimeout(render, 1200);
  }));
  return [...head("Contact", title, sub), form];
}

// ---------- auth pages ----------
function passwordInput(ph, auto) { return $("input", { type: "password", placeholder: ph, maxlength: "128", autocomplete: auto, required: "required" }); }
function afterAuthRoute(role) {
  const next = sessionStorage.getItem("pb_next"); sessionStorage.removeItem("pb_next");
  if (role === "organization") return next && next.startsWith("#/org") ? next : "#/org";
  return next && !/signin|register|forgot|reset|#\/org/.test(next) ? next : "#/dashboard";
}
function authPage(mode) {
  if (S.me) { location.hash = isOrg() ? "#/org" : "#/dashboard"; return []; }
  const isReg = mode === "register";
  const preType = new URLSearchParams(location.hash.split("?")[1] || "").get("type") === "organization" ? "organization" : "user";
  const err = $("p", { class: "err-text" });
  const name = input("", { maxlength: "120", autocomplete: "name", required: "required" });
  const contactPerson = input("", { maxlength: "120", autocomplete: "name" });
  const email = input("", { type: "email", maxlength: "200", autocomplete: "email", required: "required" });
  const pw = passwordInput("8+ characters with letters and numbers", isReg ? "new-password" : "current-password");
  const pw2 = passwordInput("Re-enter password", "new-password");
  const radio = (v, t, d) => $("label", {}, $("input", { type: "radio", name: "role", value: v, checked: v === preType ? "checked" : false }), $("b", { text: t }), $("small", { text: d }));
  const roleSeg = $("div", { class: "seg", role: "radiogroup", "aria-label": "Account type" },
    radio("user", "Student / User", "Discover, save and track opportunities"), radio("organization", "Organization", "Submit opportunities and contact admin"));
  const nameLabel = $("span", { text: preType === "organization" ? "Organization name *" : "Full name *" });
  const contactField = field("Contact person", contactPerson);
  contactField.hidden = preType !== "organization";
  roleSeg.addEventListener("change", () => {
    const org = roleSeg.querySelector("input:checked").value === "organization";
    nameLabel.textContent = org ? "Organization name *" : "Full name *"; contactField.hidden = !org;
  });
  const btn = $("button", { class: "btn primary w100", type: "submit", text: isReg ? "Create account" : "Sign in" });
  const form = $("form", { class: "panel form auth", novalidate: "novalidate" }, $("div", { class: "auth-brand" }, brand()),
    $("h2", { text: isReg ? "Create your free account" : "Welcome back" }),
    $("p", { class: "sub", text: isReg ? "Choose your account type to get started." : "Sign in to your PathBridge account." }),
    isReg ? roleSeg : null,
    isReg ? $("label", { class: "field" }, nameLabel, name) : null, isReg ? contactField : null,
    field("Email *", email), field("Password *", pw), isReg ? field("Confirm password *", pw2) : null,
    !isReg ? $("a", { class: "src ok-text", href: "#/forgot", text: "Forgot password?" }) : null,
    err, btn,
    $("p", { class: "src center" }, isReg ? "Already have an account? " : "New to PathBridge? ",
      $("a", { class: "ok-text", href: isReg ? "#/signin" : "#/register", text: isReg ? "Sign in" : "Create one" })),
    $("p", { class: "src center", text: "Passwords are stored only as salted hashes. Your data is private to your account." }));
  form.addEventListener("submit", busy(btn, err, async () => {
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email.value.trim())) throw new Error("Enter a valid email address.");
    if (isReg) {
      if (name.value.trim().length < 2) throw new Error("Please enter a name.");
      if (pw.value.length < 8 || !/[A-Za-z]/.test(pw.value) || !/\d/.test(pw.value)) throw new Error("Password must be 8+ characters with letters and numbers.");
      if (pw.value !== pw2.value) throw new Error("Passwords do not match.");
      const role = roleSeg.querySelector("input:checked").value;
      const r = await api("auth?action=register", { method: "POST", body: { role, name: name.value, contactPerson: contactPerson.value, email: email.value, password: pw.value } });
      S.recovery = { code: r.recoveryCode, next: role === "organization" ? "#/org/profile" : "#/profile" };
      await refreshUser(); location.hash = "#/recovery-code";
    } else {
      if (!pw.value) throw new Error("Enter your password.");
      const r = await api("auth?action=login", { method: "POST", body: { email: email.value, password: pw.value } });
      await refreshUser(); toast(`Welcome back, ${String(r.name || "").split(" ")[0]}`); location.hash = afterAuthRoute(r.role);
    }
  }));
  return [form];
}
function recoveryCodePage() {
  if (!S.recovery) { location.hash = S.me ? (isOrg() ? "#/org" : "#/dashboard") : "#/signin"; return []; }
  const { code, next } = S.recovery;
  const ack = $("input", { type: "checkbox" });
  const btn = $("button", { class: "btn primary w100", disabled: "disabled", text: "Continue" });
  ack.addEventListener("change", () => { btn.disabled = !ack.checked; });
  btn.addEventListener("click", () => { S.recovery = null; location.hash = next; });
  return [$("div", { class: "panel form auth" }, $("div", { class: "auth-brand" }, brand()),
    $("h2", { text: "Save your recovery code" }),
    $("p", { class: "sub", text: "If you forget your password, you'll need this code to reset it. It is shown only once and we store only a hash of it." }),
    $("div", { class: "code", text: code }),
    $("button", { class: "btn sm", text: "Copy code", onclick: async () => { try { await navigator.clipboard.writeText(code); toast("Copied"); } catch { toast("Copy failed - write it down", true); } } }),
    $("label", { class: "check" }, ack, "I have saved my recovery code somewhere safe"), btn)];
}
let resetState = null;
function forgotPage() {
  const email = input("", { type: "email", maxlength: "200", autocomplete: "email", required: "required" });
  const code = input("", { maxlength: "30", placeholder: "XXXX-XXXX-XXXX-XXXX-XXXX", autocomplete: "one-time-code", required: "required" });
  const err = $("p", { class: "err-text" });
  const btn = $("button", { class: "btn primary w100", type: "submit", text: "Verify recovery code" });
  const form = $("form", { class: "panel form auth", novalidate: "novalidate" }, $("div", { class: "auth-brand" }, brand()),
    $("h2", { text: "Forgot password" }),
    $("p", { class: "sub", text: "Enter your account email and the recovery code you saved when you created your account." }),
    field("Email *", email), field("Recovery code *", code), err, btn,
    $("p", { class: "src center" }, "Remembered it? ", $("a", { class: "ok-text", href: "#/signin", text: "Sign in" })),
    $("p", { class: "src center" }, "Lost your recovery code? ", $("a", { class: "ok-text", href: "#/contact", text: "Contact support" })));
  form.addEventListener("submit", busy(btn, err, async () => {
    if (!email.value.trim() || code.value.replace(/[^A-Fa-f0-9]/g, "").length !== 20) throw new Error("Enter your email and the 20-character recovery code.");
    await api("auth?action=verify-recovery", { method: "POST", body: { email: email.value, recoveryCode: code.value } });
    resetState = { email: email.value, recoveryCode: code.value }; location.hash = "#/reset";
  }));
  return [form];
}
function resetPage() {
  if (!resetState) { location.hash = "#/forgot"; return []; }
  const pw = passwordInput("New password", "new-password"), pw2 = passwordInput("Confirm new password", "new-password");
  const err = $("p", { class: "err-text" }), out = $("div");
  const btn = $("button", { class: "btn primary w100", type: "submit", text: "Reset password" });
  const form = $("form", { class: "panel form auth", novalidate: "novalidate" }, $("div", { class: "auth-brand" }, brand()),
    $("h2", { text: "Reset password" }), $("p", { class: "sub", text: `Choose a new password for ${resetState.email}.` }),
    field("New password *", pw, "8+ characters with letters and numbers"), field("Confirm new password *", pw2), err, btn, out);
  form.addEventListener("submit", busy(btn, err, async () => {
    if (pw.value !== pw2.value) throw new Error("Passwords do not match.");
    const r = await api("auth?action=reset", { method: "POST", body: { ...resetState, newPassword: pw.value } });
    resetState = null;
    form.replaceChildren($("h2", { text: "Password reset" }),
      $("div", { class: "alert good", text: "Your password has been changed. Your old recovery code no longer works - save this new one:" }),
      $("div", { class: "code", text: r.recoveryCode }),
      $("a", { class: "btn primary w100", href: "#/signin", text: "Sign in with your new password" }));
  }));
  return [form];
}

// ---------- user area ----------
async function dashPage() {
  const d = await dashboard();
  const st = d.stats;
  const stat = (l, v, h, href, ic) => $("a", { class: "panel stat", href }, $("div", { class: "stat-top" }, $("div", { class: "l", text: l }), ic ? $("span", { class: "stat-ic" }, icon(ic)) : null), $("div", { class: "big", text: v }), $("div", { class: "h", text: h }));
  const soon = d.deadlines.filter((t) => daysLeft(t.DEADLINE) <= 3);
  return [
    $("section", { class: "banner row" }, avatarEl(d.profile.name, d.profile.avatarVersion, "avatar", "avatar lg"),
      $("div", { class: "grow" },
        $("h1", { text: `Welcome back, ${String(d.profile.name || "there").split(" ")[0]}` }),
        $("p", { text: st.matches ? `${st.matches} open opportunities match your profile. ${st.upcomingDeadlines ? `${st.upcomingDeadlines} tracked deadline${st.upcomingDeadlines > 1 ? "s" : ""} in the next ${st.deadlineWindowDays} days.` : "Keep exploring and saving what fits."}` : "Complete your profile to unlock better matches." }),
        $("p", { class: "src", text: `Profile ${d.profile.completion}% complete${d.profile.institution ? " · " + d.profile.institution : ""}` })),
      d.profile.completion < 80 ? $("a", { class: "btn sm", href: "#/profile", text: "Complete your profile" }) : null),
    d.prefs.deadlineAlerts && soon.length ? $("div", { class: "alert" },
      `Deadline alert: ${soon.map((t) => `${t.TITLE.slice(0, 40)} (${daysLeft(t.DEADLINE) === 0 ? "today" : daysLeft(t.DEADLINE) + "d"})`).join(" · ")}`) : null,
    $("div", { class: "grid g4 mt" },
      stat("Total opportunities", st.totalOpportunities, "open right now", "#/explore", "layers"),
      stat("Saved", st.saved, "on your shortlist", "#/saved", "bookmark"),
      stat("Applications submitted", st.submitted, "confirmed by you", "#/applied", "applied"),
      stat("In progress", st.inProgress, "applied, in progress or interview", "#/tracker", "kanban"),
      stat("Upcoming deadlines", st.upcomingDeadlines, `tracked, next ${st.deadlineWindowDays} days`, "#/tracker", "clock")),
    $("div", { class: "two mt2" },
      $("div", {}, ...head("For you", "Recommended opportunities", "Ranked by your skills, interests, education and goals."),
        d.recommended.length ? $("div", { class: "grid g2" }, d.recommended.map(card)) : empty("No matches yet", "Add skills and interests to your profile.", $("a", { class: "btn sm", href: "#/profile", text: "Edit profile" })),
        ...head("New", "Recently added"),
        $("div", { class: "panel list" }, d.recent.map((o) => $("a", { href: `#/opportunity/${encodeURIComponent(o.OPPORTUNITY_ID)}` },
          $("span", { class: "grow" }, $("b", { text: o.TITLE.slice(0, 60) }), $("span", { class: "src", text: ` · ${o.CATEGORY} · ${o.ORGANIZATION}` })), deadlineChip(o.DEADLINE))))),
      $("div", {},
        ...head("Quick actions", "Get things done"),
        $("div", { class: "panel row" },
          $("a", { class: "btn sm", href: "#/explore", text: "Discover" }), $("a", { class: "btn sm", href: "#/tracker", text: "My Tracker" }),
          $("a", { class: "btn sm", href: "#/profile", text: "Edit profile" }), $("a", { class: "btn sm", href: "#/explore/Scholarships", text: "Scholarships" })),
        ...head("Deadlines", "Upcoming deadlines"),
        $("div", { class: "panel list" }, d.deadlines.length ? d.deadlines.map((t) =>
          $("a", { href: `#/opportunity/${encodeURIComponent(t.OPPORTUNITY_ID)}` }, $("span", { class: "desc grow", text: t.TITLE.slice(0, 48) }), deadlineChip(t.DEADLINE)))
          : $("p", { class: "src", text: `No tracked deadlines in the next ${st.deadlineWindowDays} days. Save opportunities to see them here.` })),
        ...head("Activity", "Application activity"),
        $("div", { class: "panel list" }, d.activity.length ? d.activity.map((t) =>
          $("a", { href: "#/tracker" }, $("span", { class: "grow" }, $("span", { class: "desc", text: t.TITLE.slice(0, 40) }), $("span", { class: "src", text: ` · ${t.UPDATED_AT}` })), badge(t.STATUS)))
          : $("p", { class: "src", text: "No activity yet. Save or apply to an opportunity to start tracking." })),
        $("div", { class: "panel mt" }, $("h3", { text: "Pipeline" }), STATUSES.map((s) => $("div", { class: "row between" }, badge(s), $("b", { text: st.byStatus[s] })))))),
  ];
}

function trackerTable(rows, { onChange }) {
  return $("table", { class: "tbl" },
    $("thead", {}, $("tr", {}, ["Opportunity", "Category", "Status", "Deadline", "Saved", "Applied", "Official link", "Notes", ""].map((h) => $("th", { text: h })))),
    $("tbody", {}, rows.map((t) => {
      const sel = select(STATUSES, t.STATUS, { "aria-label": `Status for ${t.TITLE}` });
      const notes = textarea(t.NOTES || "", { rows: "2", maxlength: "500", placeholder: "Add notes", "aria-label": "Notes" });
      const url = safeUrl(t.APPLY_URL);
      sel.addEventListener("change", () => onChange(t, { status: sel.value }, sel));
      notes.addEventListener("change", () => onChange(t, { notes: notes.value.slice(0, 500) }, notes));
      const rm = $("button", { class: "btn sm", text: "Remove" });
      rm.addEventListener("click", () => { if (confirm(`Remove "${t.TITLE}" from your tracker?`)) onChange(t, null, rm); });
      return $("tr", {},
        $("td", { "data-l": "Opportunity" }, $("a", { class: "t", href: `#/opportunity/${encodeURIComponent(t.OPPORTUNITY_ID)}`, text: t.TITLE }), $("span", { class: "o", text: t.ORGANIZATION })),
        $("td", { "data-l": "Category", text: t.CATEGORY }),
        $("td", { "data-l": "Status" }, badge(t.STATUS), $("div", { class: "mt" }, sel)),
        $("td", { "data-l": "Deadline" }, $("div", { text: fmt(t.DEADLINE) }), deadlineChip(t.DEADLINE)),
        $("td", { "data-l": "Date saved", text: fmt(t.SAVED_AT) }),
        $("td", { "data-l": "Date applied", text: t.APPLIED_AT ? fmt(t.APPLIED_AT) : "-" }),
        $("td", { "data-l": "Official link" }, url ? $("a", { class: "btn sm", href: url, target: "_blank", rel: "noopener noreferrer", text: host(url) || "Open" }) : $("span", { class: "src", text: "Unavailable" })),
        $("td", { "data-l": "Notes" }, notes),
        $("td", { "data-l": "Actions" }, $("div", { class: "acts" }, rm)));
    })));
}
async function updateTracker(t, patch, ctrl) {
  if (ctrl) ctrl.disabled = true;
  try {
    if (patch === null) { await api("tracker", { method: "DELETE", body: { applicationId: t.APPLICATION_ID } }); toast("Removed from tracker"); }
    else { await api("tracker", { method: "PATCH", body: { applicationId: t.APPLICATION_ID, ...patch } }); toast(patch.status ? `Status updated to ${patch.status}` : "Notes saved"); }
    await reloadTracker();
    if (patch === null || patch.status) render();
  } catch (e) { toast(e.message, true); if (ctrl) ctrl.disabled = false; }
}
let trackerTab = "All";
async function trackerPage() {
  await reloadTracker();
  let prefs = { hideExpired: false };
  try { prefs = (await dashboard()).prefs; } catch { /* defaults */ }
  const all = S.tracker.filter((t) => !(prefs.hideExpired && t.STATUS === "Expired"));
  const counts = Object.fromEntries(STATUSES.map((s) => [s, all.filter((t) => t.STATUS === s).length]));
  const rows = trackerTab === "All" ? all : all.filter((t) => t.STATUS === trackerTab);
  const tabs = $("div", { class: "tabs", role: "tablist" }, ["All", ...STATUSES].map((s) =>
    $("button", { class: s === trackerTab ? "on" : "", role: "tab", "aria-selected": String(s === trackerTab), onclick: () => { trackerTab = s; render(); } },
      s, $("b", { text: s === "All" ? all.length : counts[s] }))));
  return [...head("My Tracker", "Saved & applied opportunities", "Every opportunity you save or apply to, with status, dates and the official link. Saved to your account."),
    tabs, prefs.hideExpired ? $("p", { class: "src", text: "Expired items are hidden (change this in Settings)." }) : null,
    rows.length ? trackerTable(rows, { onChange: updateTracker })
      : empty(trackerTab === "All" ? "Your tracker is empty" : `No ${trackerTab} items`, "Save an opportunity or apply to one to start tracking it here.", $("a", { class: "btn sm primary", href: "#/explore", text: "Discover opportunities" }))];
}
async function savedPage() {
  await reloadTracker();
  const rows = S.tracker.filter((t) => t.STATUS === "Saved");
  return [...head("Saved", "Saved opportunities", "Your shortlist. Apply on the official website, then confirm to move it to Applied."),
    rows.length ? $("div", { class: "grid g2" }, rows.map((t) => {
      const o = { ...t, DESCRIPTION: "" };
      const url = safeUrl(t.APPLY_URL);
      return $("article", { class: "card" },
        $("div", { class: "head" }, catIcon(t.CATEGORY),
          $("div", { class: "grow" }, $("a", { class: "t", href: `#/opportunity/${encodeURIComponent(t.OPPORTUNITY_ID)}`, text: t.TITLE }), $("div", { class: "o", text: t.ORGANIZATION }))),
        $("div", { class: "chips" }, badge(t.STATUS), deadlineChip(t.DEADLINE), $("span", { class: "chip", text: t.CATEGORY })),
        $("div", { class: "src", text: `Saved ${fmt(t.SAVED_AT)} · ${url ? "Official website: " + host(url) : "Official link unavailable"}` }),
        $("div", { class: "actions" }, applyButton(o),
          $("button", { class: "btn sm", text: "Mark applied", onclick: () => markApplied(t.OPPORTUNITY_ID) }),
          $("button", { class: "btn sm", text: "Remove", onclick: (e) => updateTracker(t, null, e.currentTarget) })));
    })) : empty("No saved opportunities", "Click Save on any opportunity to add it here.", $("a", { class: "btn sm primary", href: "#/explore", text: "Discover opportunities" }))];
}
async function appliedPage() {
  await reloadTracker();
  const rows = S.tracker.filter((t) => t.APPLIED_AT);
  return [...head("Applied", "Applied opportunities", "Applications you've confirmed. Update the status as you hear back."),
    rows.length ? trackerTable(rows, { onChange: updateTracker })
      : empty("No applications yet", "After applying on an official website, confirm it with \"Mark applied\" to see it here.", $("a", { class: "btn sm primary", href: "#/saved", text: "Go to Saved" }))];
}

function readFileB64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });
}
function uploader({ kind, label, accept, maxKB, types, onDone }) {
  const inp = $("input", { type: "file", accept, "aria-label": label });
  const err = $("p", { class: "err-text" });
  const btn = $("button", { class: "btn sm", type: "button", text: label });
  btn.addEventListener("click", () => inp.click());
  inp.addEventListener("change", busy(btn, err, async () => {
    const f = inp.files[0]; inp.value = "";
    if (!f) return;
    if (!types.includes(f.type)) throw new Error(kind === "resume" ? "Please choose a PDF file." : "Please choose a PNG, JPEG or WebP image.");
    if (f.size > maxKB * 1024) throw new Error(`File is too large (max ${maxKB >= 1024 ? maxKB / 1024 + " MB" : maxKB + " KB"}).`);
    await api(`files?kind=${kind}`, { method: "POST", body: { mime: f.type, filename: f.name, data: await readFileB64(f) } });
    toast(`${kind === "resume" ? "Resume" : kind === "logo" ? "Logo" : "Profile picture"} uploaded`);
    S.dash = null; await onDone();
  }));
  inp.hidden = true;
  return $("div", {}, inp, btn, err);
}
async function profilePage() {
  const p = await api("profile");
  S.avatarV = p.AVATAR_VERSION;
  const f = {
    FULL_NAME: input(p.FULL_NAME, { maxlength: "120", required: "required", autocomplete: "name" }),
    PHONE: input(p.PHONE, { type: "tel", maxlength: "20", placeholder: "+91 98765 43210", autocomplete: "tel" }),
    LOCATION: input(p.LOCATION, { maxlength: "120", placeholder: "City" }),
    INSTITUTION: input(p.INSTITUTION, { placeholder: "College / University" }),
    EDUCATION_LEVEL: select(EDU, p.EDUCATION_LEVEL || "Undergraduate"),
    DEGREE: select(DEGREES, p.DEGREE || "B.Tech / B.E."),
    BRANCH: input(p.BRANCH || p.FIELD_OF_STUDY, { maxlength: "120", placeholder: "Computer Science" }),
    EDUCATION_YEAR: input(p.EDUCATION_YEAR || 1, { type: "number", min: "1", max: "6" }),
    GRADUATION_YEAR: input(p.GRADUATION_YEAR || new Date().getFullYear() + 2, { type: "number", min: "2000", max: "2040" }),
    CGPA: input(p.CGPA ?? "", { type: "number", min: "0", max: "10", step: "0.01" }),
    SKILLS: input(p.SKILLS, { maxlength: "1000", placeholder: "Python, SQL, React" }),
    INTERESTS: input(p.INTERESTS, { maxlength: "1000", placeholder: "AI, Fintech, Web Development" }),
    CAREER_GOAL: textarea(p.CAREER_GOAL, { maxlength: "500" }),
    BIO: textarea(p.BIO, { maxlength: "600", placeholder: "A few lines about you" }),
  };
  const err = $("p", { class: "err-text" });
  const btn = $("button", { class: "btn primary", type: "submit", text: "Save profile" });
  const form = $("form", { class: "panel form mt" },
    $("h3", { text: "Edit profile" }),
    $("div", { class: "grid g2" },
      field("Full name *", f.FULL_NAME), field("Email", input(p.EMAIL, { disabled: "disabled" }), "Email is your sign-in ID"),
      field("Phone number", f.PHONE), field("Location", f.LOCATION),
      field("College / University", f.INSTITUTION), field("Current education level", f.EDUCATION_LEVEL),
      field("Degree", f.DEGREE), field("Course / Branch", f.BRANCH),
      field("Current year of study", f.EDUCATION_YEAR), field("Graduation year", f.GRADUATION_YEAR),
      field("CGPA (out of 10)", f.CGPA), field("Skills (comma separated)", f.SKILLS)),
    field("Interests (comma separated)", f.INTERESTS), field("Career goal", f.CAREER_GOAL), field("Short biography", f.BIO), err, btn);
  form.addEventListener("submit", busy(btn, err, async () => {
    await api("profile", { method: "PUT", body: Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) });
    S.dash = null; toast("Profile saved"); await refreshUser(); render();
  }));
  const chips = (csv) => String(csv || "").split(",").filter(Boolean).map((s) => $("span", { class: "chip neon", text: s }));
  return [...head("Profile", "Your profile", "Your profile powers recommendations and eligibility checks. It is private to your account."),
    $("div", { class: "two" },
      $("div", { class: "panel" },
        $("div", { class: "row" }, avatarEl(p.FULL_NAME, p.AVATAR_VERSION, "avatar", "avatar lg"),
          $("div", { class: "grow" }, $("h3", { text: p.FULL_NAME }), $("div", { class: "src", text: [p.DEGREE, p.BRANCH, p.INSTITUTION].filter(Boolean).join(" · ") || "Add your education details" }),
            $("div", { class: "src", text: [p.EMAIL, p.PHONE, p.LOCATION].filter(Boolean).join(" · ") }))),
        p.BIO ? $("p", { class: "desc mt", text: p.BIO }) : null,
        $("div", { class: "chips" }, chips(p.SKILLS)), $("div", { class: "chips" }, chips(p.INTERESTS)),
        $("div", { class: "row mt" },
          uploader({ kind: "avatar", label: p.AVATAR_VERSION ? "Change picture" : "Upload picture", accept: "image/png,image/jpeg,image/webp", maxKB: 300, types: ["image/png", "image/jpeg", "image/webp"], onDone: async () => { await refreshUser(); render(); } }),
          p.AVATAR_VERSION ? $("button", { class: "btn sm", text: "Remove picture", onclick: async () => { await api("files?kind=avatar", { method: "DELETE" }); S.avatarV = null; S.dash = null; toast("Picture removed"); render(); } }) : null)),
      $("div", { class: "panel" }, $("h3", { text: "Resume" }),
        p.RESUME_NAME ? [$("p", { class: "desc", text: p.RESUME_NAME }), $("p", { class: "src", text: `Uploaded ${fmt(p.RESUME_UPLOADED_AT)} · private, only you can view it` }),
          $("div", { class: "row mt" }, $("a", { class: "btn sm", href: `/api/files?kind=resume&v=${encodeURIComponent(p.RESUME_UPLOADED_AT)}`, target: "_blank", rel: "noopener", text: "View resume" }),
            $("button", { class: "btn sm", text: "Delete", onclick: async () => { if (confirm("Delete your resume?")) { await api("files?kind=resume", { method: "DELETE" }); toast("Resume deleted"); render(); } } }))]
          : $("p", { class: "src", text: "No resume uploaded. PDF only, up to 2 MB." }),
        $("div", { class: "mt" }, uploader({ kind: "resume", label: p.RESUME_NAME ? "Replace resume" : "Upload resume (PDF)", accept: "application/pdf", maxKB: 2048, types: ["application/pdf"], onDone: async () => render() })))),
    form];
}

function passwordPanel() {
  const cur = passwordInput("Current password", "current-password"), np = passwordInput("New password", "new-password"), np2 = passwordInput("Confirm new password", "new-password");
  const err = $("p", { class: "err-text" }), btn = $("button", { class: "btn primary", type: "submit", text: "Change password" });
  const form = $("form", { class: "panel form" }, $("h3", { text: "Change password" }), field("Current password", cur), field("New password", np, "8+ characters with letters and numbers"), field("Confirm new password", np2), err, btn);
  form.addEventListener("submit", busy(btn, err, async () => {
    if (np.value !== np2.value) throw new Error("New passwords do not match.");
    await api("auth?action=change-password", { method: "POST", body: { currentPassword: cur.value, newPassword: np.value } });
    cur.value = np.value = np2.value = ""; toast("Password changed");
  }));
  const cur2 = passwordInput("Current password", "current-password"), err2 = $("p", { class: "err-text" }), out = $("div");
  const btn2 = $("button", { class: "btn", type: "submit", text: "Generate new recovery code" });
  const form2 = $("form", { class: "panel form" }, $("h3", { text: "Recovery code" }),
    $("p", { class: "src", text: "Used to reset your password if you forget it. Generating a new code invalidates the old one." }), field("Current password", cur2), err2, btn2, out);
  form2.addEventListener("submit", busy(btn2, err2, async () => {
    const r = await api("auth?action=new-recovery-code", { method: "POST", body: { currentPassword: cur2.value } });
    cur2.value = ""; out.replaceChildren($("div", { class: "code", text: r.recoveryCode }), $("p", { class: "src", text: "Save this code now - it won't be shown again." }));
  }));
  return [form, form2];
}
async function logout() {
  await api("auth?action=logout", { method: "POST" }).catch(() => {});
  S.me = null; S.tracker = []; S.dash = null; S.avatarV = null; S.cache.clear();
  renderChrome(); toast("Signed out"); location.hash = "#/";
}
async function settingsPage() {
  const p = await api("profile");
  const pr = p.PREFERENCES;
  const catBoxes = ORG_CATS.map((c) => $("label", { class: "check" }, $("input", { type: "checkbox", value: c, checked: pr.preferredCategories.includes(c) ? "checked" : false }), c));
  const windowSel = select([[7, "7 days"], [14, "14 days"], [30, "30 days"]], pr.deadlineWindowDays);
  const alerts = $("input", { type: "checkbox", checked: pr.deadlineAlerts ? "checked" : false });
  const hideExp = $("input", { type: "checkbox", checked: pr.hideExpired ? "checked" : false });
  const err = $("p", { class: "err-text" }), btn = $("button", { class: "btn primary", type: "submit", text: "Save preferences" });
  const prefsForm = $("form", { class: "panel form" }, $("h3", { text: "Account preferences" }),
    field("Preferred categories (boost these in recommendations)", $("div", { class: "grid g2" }, catBoxes)),
    $("h3", { class: "mt", text: "Notification preferences" }),
    $("label", { class: "check" }, alerts, "Show deadline alerts on my dashboard (tracked items closing within 3 days)"),
    field("Upcoming-deadline window", windowSel),
    $("label", { class: "check" }, hideExp, "Hide expired items in My Tracker"),
    $("p", { class: "src", text: "PathBridge does not send email yet - alerts appear in your dashboard." }), err, btn);
  prefsForm.addEventListener("submit", busy(btn, err, async () => {
    await api("profile?section=preferences", { method: "PUT", body: {
      preferredCategories: catBoxes.map((l) => l.querySelector("input")).filter((i) => i.checked).map((i) => i.value),
      deadlineWindowDays: +windowSel.value, deadlineAlerts: alerts.checked, hideExpired: hideExp.checked } });
    S.dash = null; toast("Preferences saved");
  }));
  return [...head("Settings", "Account settings"),
    $("div", { class: "grid g2" },
      $("div", { class: "panel" }, $("h3", { text: "Personal information" }),
        $("p", { class: "desc", text: `${p.FULL_NAME} · ${p.EMAIL}` }), $("p", { class: "src", text: "Edit your name, education, skills, picture and resume on your profile." }),
        $("a", { class: "btn sm mt", href: "#/profile", text: "Edit personal information" })),
      $("div", { class: "panel" }, $("h3", { text: "Privacy & visibility" }),
        $("p", { class: "desc", text: "Your profile, resume and tracker are private. They are never shown to organizations or other users." }),
        $("p", { class: "src", text: "Organizations only see the opportunities they submit." })),
      prefsForm, passwordPanel(),
      $("div", { class: "panel" }, $("h3", { text: "Sign out" }), $("p", { class: "src", text: "Ends your session on this device." }), $("button", { class: "btn mt", text: "Log out", onclick: logout }))),
  ];
}

// ---------- organization area ----------
async function orgOverview() {
  const d = await api("org?section=overview");
  const stat = (l, v, h, href) => $("a", { class: "panel stat", href }, $("div", { class: "l", text: l }), $("div", { class: "big", text: v }), $("div", { class: "h", text: h }));
  return [
    $("section", { class: "banner row" }, avatarEl(d.profile.NAME, d.profile.LOGO_VERSION, "logo", "avatar lg"),
      $("div", { class: "grow" }, $("h1", { text: d.profile.NAME }), $("p", { text: "Organization dashboard - submit opportunities and reach students." }),
        $("p", { class: "src", text: `Profile ${d.completion}% complete` })),
      d.completion < 100 ? $("a", { class: "btn sm", href: "#/org/profile", text: "Complete profile" }) : null),
    $("div", { class: "grid g4" },
      stat("Total submissions", d.stats.total, "all time", "#/org/submissions"), stat("Pending review", d.stats.pending, "awaiting PathBridge review", "#/org/submissions"),
      stat("Approved", d.stats.approved, "published to students", "#/org/submissions"), stat("Messages sent", d.stats.messages, "to the PathBridge team", "#/org/messages")),
    $("div", { class: "two mt2" },
      $("div", {}, ...head("Recent", "Recent submissions"),
        d.recent.length ? $("div", { class: "panel list" }, d.recent.map((s) => $("div", {}, $("span", { class: "grow" }, $("b", { text: s.TITLE }), $("span", { class: "src", text: ` · ${s.CATEGORY} · submitted ${fmt(s.CREATED_AT)}` })), badge(s.STATUS))))
          : empty("No submissions yet", "Submit your first opportunity for review.", $("a", { class: "btn sm primary", href: "#/org/submit", text: "Submit opportunity" }))),
      $("div", {}, ...head("Quick actions", "Get started"),
        $("div", { class: "panel form" },
          $("a", { class: "btn primary", href: "#/org/submit", text: "Submit an opportunity" }), $("a", { class: "btn", href: "#/org/messages", text: "Contact admin" }),
          $("a", { class: "btn", href: "#/org/profile", text: "Edit organization profile" })),
        $("div", { class: "notice", text: "Every submission is reviewed by the PathBridge team before it is shown to students. Make sure the application URL is your official page." }))),
  ];
}
async function orgProfilePage() {
  const p = await api("org?section=profile");
  const f = {
    NAME: input(p.NAME, { maxlength: "160", required: "required" }), EMAIL: input(p.EMAIL, { type: "email", maxlength: "200", required: "required" }),
    WEBSITE: input(p.WEBSITE, { type: "url", maxlength: "300", placeholder: "https://your-organization.org" }),
    CONTACT_PERSON: input(p.CONTACT_PERSON, { maxlength: "120" }), LOCATION: input(p.LOCATION, { maxlength: "120" }),
    DESCRIPTION: textarea(p.DESCRIPTION, { rows: "4", maxlength: "1500" }),
  };
  const err = $("p", { class: "err-text" }), btn = $("button", { class: "btn primary", type: "submit", text: "Save organization profile" });
  const form = $("form", { class: "panel form" },
    $("div", { class: "grid g2" }, field("Organization name *", f.NAME), field("Organization email *", f.EMAIL), field("Website", f.WEBSITE, "Must start with https://"),
      field("Contact person", f.CONTACT_PERSON), field("Location", f.LOCATION)), field("Description", f.DESCRIPTION), err, btn);
  form.addEventListener("submit", busy(btn, err, async () => {
    await api("org?section=profile", { method: "PUT", body: Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) });
    toast("Organization profile saved"); await refreshUser(); render();
  }));
  return [...head("Organization", "Organization profile"),
    $("div", { class: "panel row" }, avatarEl(p.NAME, p.LOGO_VERSION, "logo", "avatar lg"),
      $("div", { class: "grow" }, $("h3", { text: p.NAME }), $("div", { class: "src", text: [p.EMAIL, p.WEBSITE, p.LOCATION].filter(Boolean).join(" · ") })),
      uploader({ kind: "logo", label: p.LOGO_VERSION ? "Change logo" : "Upload logo", accept: "image/png,image/jpeg,image/webp", maxKB: 300, types: ["image/png", "image/jpeg", "image/webp"], onDone: async () => render() })),
    $("div", { class: "mt" }, form)];
}
function orgSubmitPage() {
  const minDate = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const f = {
    title: input("", { maxlength: "200", required: "required" }), category: select(ORG_CATS, "Internships"),
    description: textarea("", { rows: "5", maxlength: "4000", required: "required" }), eligibility: textarea("", { rows: "2", maxlength: "1000", placeholder: "Who can apply? e.g. UG students, CGPA 7+" }),
    location: input("", { maxlength: "120", placeholder: "City or Online" }), mode: select(["Online", "Onsite", "Hybrid"], "Online"),
    deadline: input("", { type: "date", min: minDate, required: "required" }),
    applyUrl: input("", { type: "url", maxlength: "500", placeholder: "https://your-organization.org/apply", required: "required" }),
    contactInfo: input(S.me?.email || "", { maxlength: "300", required: "required" }),
  };
  const err = $("p", { class: "err-text" }), btn = $("button", { class: "btn primary", type: "submit", text: "Submit for review" });
  const form = $("form", { class: "panel form" },
    $("div", { class: "grid g2" }, field("Opportunity title *", f.title), field("Category *", f.category)),
    field("Description * (min 30 characters)", f.description), field("Eligibility", f.eligibility),
    $("div", { class: "grid g2" }, field("Location", f.location), field("Mode", f.mode), field("Deadline *", f.deadline),
      field("Official application URL *", f.applyUrl, "Students are sent to this exact link"), field("Contact information *", f.contactInfo)), err, btn);
  form.addEventListener("submit", busy(btn, err, async () => {
    if (!/^https:\/\/[^\s]+\.[^\s]+/.test(f.applyUrl.value.trim())) throw new Error("Official application URL must start with https://");
    const r = await api("org?section=submissions", { method: "POST", body: Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) });
    toast(`Submitted - status: ${r.status}`); location.hash = "#/org/submissions";
  }));
  return [...head("Submit", "Submit an opportunity", "Submissions are saved as Pending Review and are not published until the PathBridge team verifies them."), form];
}
async function orgSubmissionsPage() {
  const rows = await api("org?section=submissions");
  return [...head("Submissions", "My submissions", "Track the review status of everything you've submitted."),
    rows.length ? $("table", { class: "tbl" },
      $("thead", {}, $("tr", {}, ["Opportunity", "Category", "Deadline", "Official URL", "Submitted", "Status"].map((h) => $("th", { text: h })))),
      $("tbody", {}, rows.map((s) => $("tr", {},
        $("td", { "data-l": "Opportunity" }, $("span", { class: "t", text: s.TITLE }), $("span", { class: "o", text: [s.LOCATION, s.MODE].filter(Boolean).join(" · ") })),
        $("td", { "data-l": "Category", text: s.CATEGORY }), $("td", { "data-l": "Deadline", text: fmt(s.DEADLINE) }),
        $("td", { "data-l": "Official URL" }, safeUrl(s.APPLY_URL) ? $("a", { class: "btn sm", href: safeUrl(s.APPLY_URL), target: "_blank", rel: "noopener noreferrer", text: host(s.APPLY_URL) }) : "-"),
        $("td", { "data-l": "Submitted", text: fmt(s.CREATED_AT) }),
        $("td", { "data-l": "Status" }, badge(s.STATUS), s.REVIEW_NOTES ? $("div", { class: "src", text: s.REVIEW_NOTES }) : null)))))
      : empty("No submissions yet", "Submit your first opportunity for review.", $("a", { class: "btn sm primary", href: "#/org/submit", text: "Submit opportunity" }))];
}
async function orgMessagesPage() {
  const [p, msgs] = await Promise.all([api("org?section=profile"), api("contact")]);
  return [...contactForm({ org: p, title: "Contact the PathBridge admin", sub: "Ask about a submission, request a featured listing, or report an issue. Messages are saved and reviewed by our team." }),
    ...head("History", "Sent messages"),
    msgs.length ? $("div", { class: "panel list" }, msgs.map((m) => $("div", {}, $("span", { class: "grow" }, $("b", { text: m.SUBJECT }), $("span", { class: "src", text: ` · ${m.CREATED_AT}` }), $("div", { class: "src", text: m.MESSAGE.slice(0, 140) })), badge(m.STATUS))))
      : $("p", { class: "src", text: "No messages sent yet." })];
}
const orgSettingsPage = () => [...head("Settings", "Organization settings"),
  $("div", { class: "grid g2" }, passwordPanel(),
    $("div", { class: "panel" }, $("h3", { text: "Account" }), $("p", { class: "desc", text: `Signed in as ${S.me.email}` }),
      $("a", { class: "btn sm mt", href: "#/org/profile", text: "Edit organization profile" }), $("button", { class: "btn mt", text: "Log out", onclick: logout })))];

// ---------- chrome, guards & router ----------
const USER_NAV = [["#/dashboard", "grid", "Dashboard"], ["#/explore", "search", "Discover Opportunities"], ["#/tracker", "kanban", "My Tracker"], ["#/saved", "bookmark", "Saved Opportunities"],
  ["#/applied", "applied", "Applied Opportunities"], ["#/profile", "user", "Profile"], ["#/settings", "sliders", "Settings"], null, ["#/about", "info", "About"]];
const ORG_NAV = [["#/org", "grid", "Overview"], ["#/org/profile", "building", "Organization Profile"], ["#/org/submit", "send", "Submit Opportunity"], ["#/org/submissions", "list", "My Submissions"],
  ["#/org/messages", "mail", "Messages / Contact Admin"], ["#/org/settings", "sliders", "Settings"], null, ["#/explore", "search", "Browse Opportunities"], ["#/about", "info", "About"]];
let sideOpen = false;
function renderChrome() {
  const links = document.getElementById("navlinks"), slot = document.getElementById("navauth");
  links.hidden = !!S.me;
  const menu = $("button", { class: "btn sm menu-btn", "aria-label": "Open menu", text: "Menu", onclick: () => { sideOpen = !sideOpen; document.querySelector(".side")?.classList.toggle("open", sideOpen); } });
  slot.replaceChildren(...(S.me
    ? [menu, $("span", { class: "src hide-sm", text: `${S.me.name} · ${isOrg() ? "Organization" : "Student"}` }), $("button", { class: "btn sm hide-sm", text: "Log out", onclick: logout })]
    : [$("a", { class: "btn sm", href: "#/signin", text: "Sign in" }), $("a", { class: "btn primary sm", href: "#/register", text: "Get started" })]));
}
function sidebar(path) {
  const nav = isOrg() ? ORG_NAV : USER_NAV;
  const cur = "#" + path;
  const best = nav.filter(Boolean).map((n) => n[0]).filter((h) => cur === h || cur.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
  return $("aside", { class: `side${sideOpen ? " open" : ""}`, "aria-label": "Account navigation" },
    brand("brand side-brand"),
    $("div", { class: "who" }, avatarEl(S.me.name, isUser() ? S.avatarV : null), $("div", {}, $("b", { text: S.me.name }), $("span", { text: isOrg() ? "Organization" : "Student" }))),
    nav.map((n) => n ? $("a", { href: n[0], class: n[0] === best ? "on" : "", "aria-current": n[0] === best ? "page" : false, onclick: () => { sideOpen = false; } }, icon(n[1]), $("span", { text: n[2] })) : $("div", { class: "sep" })),
    $("div", { class: "sep" }), $("button", { onclick: logout }, icon("logout"), $("span", { text: "Logout" })));
}

const ROUTES = {
  "": { view: home }, explore: { view: (a) => explore(a && CATS[a] ? a : "") }, opportunity: { view: (a) => detail(a) },
  about: { view: about }, contact: { view: () => contactForm() },
  signin: { view: () => authPage("signin"), bare: true }, register: { view: () => authPage("register"), bare: true },
  forgot: { view: forgotPage, bare: true }, reset: { view: resetPage, bare: true }, "recovery-code": { view: recoveryCodePage, bare: true },
  dashboard: { view: dashPage, role: "user" }, tracker: { view: trackerPage, role: "user" }, saved: { view: savedPage, role: "user" },
  applied: { view: appliedPage, role: "user" }, profile: { view: profilePage, role: "user" }, settings: { view: settingsPage, role: "user" },
  org: { role: "organization", view: (a) => ({ profile: orgProfilePage, submit: orgSubmitPage, submissions: orgSubmissionsPage, messages: orgMessagesPage, settings: orgSettingsPage }[a] || orgOverview)() },
};

let seq = 0;
async function render() {
  const my = ++seq;
  const app = document.getElementById("app");
  const path = decodeURIComponent((location.hash.replace(/^#/, "") || "/").split("?")[0]);
  const [p0 = "", p1] = path.split("/").filter(Boolean);
  const route = ROUTES[p0] || ROUTES[""];
  // Role guards: protected routes need the right account type (the API enforces this too).
  if (route.role && !S.me) return requireLogin(location.hash);
  if (route.role && S.me.role !== route.role) { toast(isOrg() ? "That page is for student accounts." : "That page is for organization accounts.", true); location.hash = isOrg() ? "#/org" : "#/dashboard"; return; }
  const shell = S.me && !route.bare;
  const content = $("div", { class: "content" }, loadingEl());
  app.className = shell ? "shell" : "wrap";
  document.body.classList.toggle("has-shell", !!shell);
  app.replaceChildren(...(shell ? [sidebar(path), content] : [content]));
  try {
    const view = await route.view(p1);
    if (my === seq) content.replaceChildren(...[view].flat(Infinity).filter(Boolean));
  } catch (e) {
    if (my === seq) content.replaceChildren(empty("Couldn't load this page", e.message || "Please try again.", $("button", { class: "btn sm", text: "Retry", onclick: render })));
  }
  if (my === seq && shell) app.querySelector(".side").replaceWith(sidebar(path));
  document.querySelectorAll("#navlinks a").forEach((a) => a.classList.toggle("on", location.hash.startsWith(a.getAttribute("href"))));
}

window.addEventListener("hashchange", () => { sideOpen = false; render(); window.scrollTo(0, 0); });
refreshUser().finally(render);
