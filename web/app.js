// PathBridge static web app. All dynamic text is set via textContent (no innerHTML with data) to prevent XSS.
"use strict";

const CATS = {
  Hackathons: "HK", Competitions: "CP", Internships: "IN", Jobs: "JB", Scholarships: "SC", Events: "EV",
  "Courses and Certifications": "CC", "Mentorship Programs": "MP",
};
const STATUSES = ["Interested", "Saved", "Applied", "Interview", "Selected", "Rejected"];
const PORTALS = [
  ["National Scholarship Portal (Govt. of India)", "https://scholarships.gov.in/"],
  ["AICTE Scholarships & Schemes", "https://www.aicte-india.org/schemes/students-development-schemes"],
  ["Buddy4Study", "https://www.buddy4study.com/scholarships"],
];
const PAGE = 12;
let DATA = [], GENERATED = "";

// ---------- helpers ----------
const $ = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
};
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === "https:" ? x.href : null; } catch { return null; } };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("pb_" + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem("pb_" + k, JSON.stringify(v)); },
};
const saved = () => store.get("saved", []);
const apps = () => store.get("apps", {});
const daysLeft = (d) => Math.ceil((new Date(d + "T23:59:59") - new Date()) / 86400000);
const fmt = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const byId = (id) => DATA.find((o) => o.OPPORTUNITY_ID === id);
function toast(msg) {
  const t = $("div", { class: "toast", text: msg, role: "status" });
  document.body.append(t); setTimeout(() => t.remove(), 1800);
}

function deadlineChip(d) {
  const n = daysLeft(d);
  if (n <= 7) return $("span", { class: "chip warn", text: n <= 0 ? "Closes today" : `${n}d left` });
  return $("span", { class: "chip", text: `Due ${fmt(d)}` });
}
const sourceChip = (o) => $("span", { class: "chip neon", text: `Listed on ${o.SOURCE_NAME}` });

function toggleSave(id) {
  const s = saved();
  const i = s.indexOf(id);
  if (i >= 0) { s.splice(i, 1); toast("Removed from saved"); } else { s.unshift(id); toast("Saved"); }
  store.set("saved", s); render();
}
function track(id) {
  const a = apps();
  if (a[id]) { toast("Already tracking"); return; }
  a[id] = { status: "Interested", notes: "", updated: Date.now() };
  store.set("apps", a); toast("Added to tracker"); render();
}

function facts(o) {
  const c = o.CATEGORY;
  const rows = ["Hackathons", "Competitions"].includes(c)
    ? [["Prize", o.STIPEND], ["Team", o.TEAM_SIZE || "See rules"], ["Mode", o.MODE], ["Themes", (o.THEMES || o.TAGS || "").replaceAll(",", ", ")]]
    : ["Internships", "Jobs"].includes(c)
      ? [["Pay", o.STIPEND || "Not disclosed"], ["Location", o.LOCATION], ["Skills", (o.REQUIRED_SKILLS || "-").replaceAll(",", ", ")], ["Eligibility", o.ELIGIBILITY_TEXT]]
      : [["Amount / reward", o.STIPEND || "See source"], ["Eligibility", o.ELIGIBILITY_TEXT], ["Mode", o.MODE], ["Location", o.LOCATION]];
  return $("div", { class: "facts" }, rows.filter(([, v]) => v).map(([k, v]) =>
    $("div", {}, `${k}: `, $("b", { text: String(v).slice(0, 60) }))));
}

function card(o) {
  const isSaved = saved().includes(o.OPPORTUNITY_ID);
  return $("article", { class: "card" },
    $("div", { class: "head" }, $("div", { class: "ic", text: CATS[o.CATEGORY] || "PB" }),
      $("div", {}, $("div", { class: "t", text: o.TITLE }), $("div", { class: "o", text: o.ORGANIZATION }))),
    $("div", { class: "chips" }, deadlineChip(o.DEADLINE), $("span", { class: "chip", text: o.CATEGORY }), sourceChip(o)),
    facts(o),
    o.DESCRIPTION ? $("div", { class: "desc", text: o.DESCRIPTION.slice(0, 170) + (o.DESCRIPTION.length > 170 ? "..." : "") }) : null,
    $("div", { class: "src", text: `Source: ${o.SOURCE_NAME} · updated ${o.LAST_CHECKED_AT ? fmt(o.LAST_CHECKED_AT.slice(0, 10)) : "recently"}` }),
    $("div", { class: "actions" },
      $("a", { class: "btn primary sm", href: `#/opportunity/${encodeURIComponent(o.OPPORTUNITY_ID)}`, text: "Details" }),
      $("button", { class: "btn sm", onclick: () => toggleSave(o.OPPORTUNITY_ID), text: isSaved ? "Saved" : "Save" }),
      $("button", { class: "btn sm", onclick: () => track(o.OPPORTUNITY_ID), text: "Track" })));
}

// ---------- pages ----------
function home() {
  const counts = {};
  DATA.forEach((o) => { counts[o.CATEGORY] = (counts[o.CATEGORY] || 0) + 1; });
  const sources = [...new Set(DATA.map((o) => o.SOURCE_NAME))];
  const featured = [];
  const seen = new Set();
  for (const o of DATA) { if (!seen.has(o.CATEGORY)) { featured.push(o); seen.add(o.CATEGORY); } if (featured.length === 6) break; }
  return [
    $("section", { class: "hero" },
      $("span", { class: "pill" }, $("i"), `${DATA.length} open opportunities from public sources`),
      $("h1", {}, "Find Opportunities.", $("br"), $("em", { text: "Build Your Future." })),
      $("p", { text: "Your gateway to hackathons, internships, scholarships, jobs, and career opportunities." }),
      $("div", { class: "cta" },
        $("a", { class: "btn primary", href: "#/explore", text: "Explore opportunities" }),
        $("a", { class: "btn", href: "#/explore/Hackathons", text: "Browse hackathons" }),
        $("a", { class: "btn", href: "#/explore/Scholarships", text: "Find scholarships" })),
      $("div", { class: "metrics" },
        $("div", {}, $("b", { text: DATA.length }), $("span", { text: "Open opportunities" })),
        $("div", {}, $("b", { text: new Set(DATA.map((o) => o.ORGANIZATION)).size }), $("span", { text: "Organizations" })),
        $("div", {}, $("b", { text: Object.keys(counts).length }), $("span", { text: "Categories" })),
        $("div", {}, $("b", { text: sources.length }), $("span", { text: "Live sources" })))),
    $("div", { class: "eyebrow", text: "Categories" }), $("h2", { text: "Browse by category" }),
    $("p", { class: "sub", text: "Every kind of opportunity a student needs, in one place." }),
    $("div", { class: "grid g4" }, Object.keys(CATS).map((c) =>
      $("a", { class: "tile", href: `#/explore/${encodeURIComponent(c)}` },
        $("div", { class: "ic", text: CATS[c] }), $("b", { text: c }), $("span", { text: `${counts[c] || 0} open` })))),
    $("div", { class: "eyebrow", text: "Featured" }), $("h2", { text: "Closing soon" }),
    $("p", { class: "sub", text: "Real listings from trusted public sources." }),
    $("div", { class: "grid g3" }, featured.map(card)),
    $("div", { class: "eyebrow", text: "How it works" }), $("h2", { text: "From discovery to application" }),
    $("div", { class: "grid g4", style: "margin-top:14px" }, [
      ["1", "Discover", "Search and filter opportunities across every category."],
      ["2", "Check details", "See eligibility, prizes, stipends, deadlines and the original source."],
      ["3", "Save & track", "Shortlist and move applications from Interested to Selected."],
      ["4", "Apply officially", "Apply on the organizer's official page - never through a middleman."],
    ].map(([n, t, d]) => $("div", { class: "feature" }, $("div", { class: "num", text: n }), $("h4", { text: t }), $("p", { text: d })))),
    $("div", { class: "notice", text: `Sources: ${sources.join(" · ")} · plus official links to NSP, AICTE, Buddy4Study. Data refreshed ${GENERATED}.` }),
  ];
}

function explore(cat) {
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  const state = { text: q.get("q") || "", cat: cat || q.get("cat") || "", mode: q.get("mode") || "", sort: q.get("sort") || "soon", page: +q.get("p") || 1 };
  const go = (patch) => {
    const s = { ...state, ...patch };
    const p = new URLSearchParams();
    if (s.text) p.set("q", s.text); if (s.mode) p.set("mode", s.mode); if (s.sort !== "soon") p.set("sort", s.sort);
    if (!cat && s.cat) p.set("cat", s.cat); if (s.page > 1) p.set("p", s.page);
    location.hash = `#/explore${cat ? "/" + encodeURIComponent(cat) : ""}${p.toString() ? "?" + p : ""}`;
  };
  const words = state.text.toLowerCase().split(/\s+/).filter(Boolean);
  let rows = DATA.filter((o) =>
    (!state.cat || o.CATEGORY === state.cat || (state.cat === "Hackathons" && o.CATEGORY === "Competitions") ||
      (state.cat === "Events" && o.CATEGORY === "Courses and Certifications")) &&
    (!state.mode || o.MODE === state.mode) &&
    words.every((w) => [o.TITLE, o.ORGANIZATION, o.DESCRIPTION, o.REQUIRED_SKILLS, o.TAGS, o.LOCATION].join(" ").toLowerCase().includes(w)));
  rows.sort((a, b) => state.sort === "late" ? b.DEADLINE.localeCompare(a.DEADLINE) : a.DEADLINE.localeCompare(b.DEADLINE));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const page = Math.min(state.page, pages);
  const input = $("input", { type: "search", placeholder: "Search title, organization, skill, city...", value: state.text, maxlength: "120", "aria-label": "Search" });
  let timer;
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => go({ text: input.value.slice(0, 120), page: 1 }), 350); });
  const sel = (opts, val, key, label) => $("select", { "aria-label": label, onchange: (e) => go({ [key]: e.target.value, page: 1 }) },
    opts.map(([v, t]) => $("option", { value: v, selected: v === val ? "selected" : false, text: t })));
  const title = cat || "Explore opportunities";
  const out = [
    $("div", { class: "eyebrow", text: cat ? "Category" : "Explore" }), $("h2", { text: title }),
    $("p", { class: "sub", text: "Real, open listings with deadlines, eligibility and links to the official source." }),
    $("div", { class: "filters" }, input,
      cat ? sel([["", "All modes"], ["Online", "Online"], ["Onsite", "Onsite"], ["Hybrid", "Hybrid"]], state.mode, "mode", "Mode")
        : sel([["", "All categories"], ...Object.keys(CATS).map((c) => [c, c])], state.cat, "cat", "Category"),
      cat ? sel([["soon", "Deadline: soonest"], ["late", "Deadline: latest"]], state.sort, "sort", "Sort")
        : sel([["", "All modes"], ["Online", "Online"], ["Onsite", "Onsite"], ["Hybrid", "Hybrid"]], state.mode, "mode", "Mode"),
      cat ? $("button", { class: "btn", onclick: () => (location.hash = `#/explore/${encodeURIComponent(cat)}`), text: "Clear filters" })
        : sel([["soon", "Deadline: soonest"], ["late", "Deadline: latest"]], state.sort, "sort", "Sort")),
    $("div", { class: "count" }, $("b", { text: rows.length }), " opportunities found"),
    rows.length ? $("div", { class: "grid g2" }, rows.slice((page - 1) * PAGE, page * PAGE).map(card))
      : $("div", { class: "empty" }, $("b", { text: "No opportunities match" }), "Try a broader search or remove a filter."),
    pages > 1 ? $("div", { class: "pager" },
      $("button", { class: "btn sm", disabled: page <= 1 ? "disabled" : false, onclick: () => go({ page: page - 1 }), text: "Previous" }),
      $("span", { text: `Page ${page} of ${pages}` }),
      $("button", { class: "btn sm", disabled: page >= pages ? "disabled" : false, onclick: () => go({ page: page + 1 }), text: "Next" })) : null,
  ];
  if (cat === "Scholarships") {
    out.push($("div", { class: "eyebrow", text: "Official sources" }), $("h2", { text: "Official scholarship portals" }),
      $("div", { class: "grid g3", style: "margin-top:12px" }, PORTALS.map(([n, u]) =>
        $("div", { class: "panel" }, $("b", { text: n }), $("p", { class: "src", text: "Official portal · linked, not copied" }),
          $("a", { class: "btn sm", href: u, target: "_blank", rel: "noopener noreferrer", text: "Visit official site" })))));
  }
  setTimeout(() => { if (state.text) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); } });
  return out;
}

function detail(id) {
  const o = byId(id);
  if (!o) return [$("div", { class: "empty" }, $("b", { text: "Opportunity not found" }), "It may have closed or been removed by its source.")];
  const url = safeUrl(o.APPLY_URL), src = safeUrl(o.SOURCE_URL);
  const isSaved = saved().includes(id), tracked = !!apps()[id];
  const skills = (o.REQUIRED_SKILLS || "").split(",").filter(Boolean);
  return [
    $("a", { class: "btn sm", href: "#/explore", style: "margin-top:20px", text: "Back to explore" }),
    $("section", { class: "banner" },
      $("div", { class: "chips" }, $("span", { class: "chip", text: o.CATEGORY }), sourceChip(o), deadlineChip(o.DEADLINE)),
      $("h1", { text: o.TITLE }), $("p", { text: `${o.ORGANIZATION} · ${o.LOCATION} (${o.MODE})` }),
      $("div", { class: "cta" },
        url ? $("a", { class: "btn primary", href: url, target: "_blank", rel: "noopener noreferrer", text: "Apply on official site" }) : null,
        $("button", { class: "btn", onclick: () => toggleSave(id), text: isSaved ? "Saved" : "Save" }),
        $("button", { class: "btn", onclick: () => track(id), disabled: tracked ? "disabled" : false, text: tracked ? "Tracking" : "Track application" }))),
    $("div", { class: "two" },
      $("div", { class: "panel" }, $("h3", { text: "Overview" }),
        $("p", { class: "desc", text: o.DESCRIPTION || "See the official listing for full details." }),
        facts(o),
        $("h3", { text: "Skills", style: "margin-top:14px" }),
        $("div", { class: "chips" }, skills.length ? skills.map((s) => $("span", { class: "chip neon", text: s })) : $("span", { class: "chip", text: "No specific skills listed" }))),
      $("div", {},
        $("div", { class: "panel" }, $("h3", { text: "Eligibility" }),
          $("p", { class: "desc", text: o.ELIGIBILITY_TEXT || "See official page" }),
          $("p", { class: "src", text: `Education: ${(o.ELIGIBLE_EDUCATION || "Open").replaceAll(",", ", ")}` }),
          $("p", { class: "src", text: `Deadline: ${fmt(o.DEADLINE)} (${Math.max(0, daysLeft(o.DEADLINE))} days left)` })),
        $("div", { class: "panel", style: "margin-top:16px" }, $("h3", { text: "Source" }),
          $("p", { class: "src", text: `Listed by ${o.SOURCE_NAME}. PathBridge shows a summary; confirm details on the official page.` }),
          src ? $("a", { class: "btn sm", href: src, target: "_blank", rel: "noopener noreferrer", text: "View original listing" }) : null))),
  ];
}

function tracker() {
  const s = saved(), a = apps();
  const update = (id, patch) => { const x = apps(); x[id] = { ...x[id], ...patch, updated: Date.now() }; store.set("apps", x); render(); };
  const out = [
    $("div", { class: "eyebrow", text: "Tracker" }), $("h2", { text: "Saved & applications" }),
    $("p", { class: "sub", text: "Stored privately in this browser. Nothing is sent to a server." }),
    $("h3", { text: `Saved (${s.length})` }),
    s.length ? $("div", { class: "grid g2" }, s.map(byId).filter(Boolean).map(card))
      : $("div", { class: "empty" }, $("b", { text: "Nothing saved yet" }), "Click Save on any opportunity."),
    $("h3", { text: "Application pipeline", style: "margin-top:28px" }),
  ];
  const ids = Object.keys(a).filter(byId);
  if (!ids.length) { out.push($("div", { class: "empty" }, $("b", { text: "No applications tracked" }), "Click Track on any opportunity.")); return out; }
  out.push($("div", { class: "kan" }, STATUSES.map((st) => {
    const group = ids.filter((id) => a[id].status === st);
    return $("div", {}, $("div", { class: "col-h" }, $("span", { text: st }), $("span", { text: group.length })),
      group.map((id) => {
        const o = byId(id);
        const notes = $("textarea", { rows: "2", maxlength: "500", placeholder: "Notes", "aria-label": "Notes" });
        notes.value = a[id].notes || "";
        notes.addEventListener("change", () => update(id, { notes: notes.value.slice(0, 500) }));
        return $("div", { class: "card", style: "margin-bottom:10px" },
          $("a", { class: "t", href: `#/opportunity/${encodeURIComponent(id)}`, text: o.TITLE }),
          $("div", { class: "chips" }, deadlineChip(o.DEADLINE)),
          $("select", { "aria-label": "Status", onchange: (e) => update(id, { status: e.target.value }) },
            STATUSES.map((x) => $("option", { value: x, selected: x === st ? "selected" : false, text: x }))),
          notes,
          $("button", { class: "btn sm", style: "margin-top:8px", text: "Remove",
            onclick: () => { const x = apps(); delete x[id]; store.set("apps", x); render(); } }));
      }));
  })));
  return out;
}

// ---------- router ----------
function render() {
  const app = document.getElementById("app");
  const path = decodeURIComponent((location.hash.replace(/^#/, "") || "/").split("?")[0]);
  const parts = path.split("/").filter(Boolean);
  let view;
  if (!parts.length) view = home();
  else if (parts[0] === "explore") view = explore(parts[1] && CATS[parts[1]] ? parts[1] : "");
  else if (parts[0] === "opportunity") view = detail(parts[1]);
  else if (parts[0] === "tracker") view = tracker();
  else view = home();
  app.replaceChildren(...[view].flat());
  document.querySelectorAll("#navlinks a").forEach((a) => a.classList.toggle("on", location.hash.startsWith(a.getAttribute("href"))));
}

window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
fetch("/data.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((d) => { DATA = d.items.sort((a, b) => a.DEADLINE.localeCompare(b.DEADLINE)); GENERATED = d.generated; render(); })
  .catch(() => {
    document.getElementById("app").replaceChildren($("div", { class: "empty", style: "margin-top:40px" },
      $("b", { text: "Couldn't load opportunities" }), "Please refresh the page."));
  });
