"""PathBridge design system: theme CSS + reusable components.

All dynamic text is escaped with html.escape before being rendered as HTML; URLs are restricted to https.
"""
from __future__ import annotations

import html
from datetime import date

import streamlit as st

from frontend import state

CATEGORY_STYLE = {  # category -> (material symbol, short label)
    "Hackathons": ("code", "Hackathon"),
    "Internships": ("work_history", "Internship"),
    "Jobs": ("business_center", "Job"),
    "Scholarships": ("school", "Scholarship"),
    "Events": ("event", "Event"),
    "Competitions": ("emoji_events", "Competition"),
    "Courses and Certifications": ("menu_book", "Course"),
    "Mentorship Programs": ("diversity_3", "Mentorship"),
}

CSS = """
<style>
:root { --bg:#080B09; --bg2:#101512; --card:#151C17; --neon:#B6FF4A; --green:#78D83C; --text:#FFFFFF;
        --muted:#A0AAA2; --line:#28342B; --card2:#1A231D; }
html, body, .stApp, [class*="css"] { font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif; }
.stApp { background: var(--bg); color: var(--text); }
.block-container { padding-top: 1.2rem; padding-bottom: 4rem; max-width: 1280px; }
h1, h2, h3, h4 { color: var(--text); letter-spacing: -0.025em; }
a { color: var(--neon); }
.ms { font-family: 'Material Symbols Rounded'; font-weight: normal; font-style: normal; line-height: 1;
      letter-spacing: normal; text-transform: none; display: inline-block; white-space: nowrap; direction: ltr;
      -webkit-font-feature-settings: 'liga'; font-feature-settings: 'liga'; -webkit-font-smoothing: antialiased; }
header[data-testid="stHeader"] { background: transparent; }

/* Sidebar */
section[data-testid="stSidebar"] { background: var(--bg2); border-right: 1px solid var(--line); }
section[data-testid="stSidebar"] div[role="radiogroup"] { gap: 0; }
section[data-testid="stSidebar"] div[role="radiogroup"] label { padding: 7px 12px; border-radius: 10px; margin: 0 0 1px; width: 100%;
        transition: background .15s, color .15s; color: var(--muted); }
section[data-testid="stSidebar"] div[role="radiogroup"] label p { font-size: .92rem; }
section[data-testid="stSidebar"] div[role="radiogroup"] label:hover { background: var(--card); color: var(--text); }
section[data-testid="stSidebar"] div[role="radiogroup"] label:has(input:checked) { background: rgba(182,255,74,.10); color: var(--neon);
        box-shadow: inset 2px 0 0 var(--neon); }
section[data-testid="stSidebar"] div[role="radiogroup"] label > div:first-child { display: none; }
.pb-brand { display:flex; align-items:center; gap:10px; font-weight:800; font-size:1.25rem; color:#fff; margin: 2px 0 14px; letter-spacing:-.02em; }
.pb-logo { width:32px; height:32px; border-radius:9px; background: var(--neon); color: var(--bg); display:flex; align-items:center;
        justify-content:center; font-size:20px; box-shadow: 0 0 24px rgba(182,255,74,.35); }
.pb-user { display:flex; gap:10px; align-items:center; padding:10px; border:1px solid var(--line); border-radius:12px; background: var(--card); }
.pb-user .av { width:34px; height:34px; border-radius:10px; background:#24301F; color:var(--neon); display:flex; align-items:center; justify-content:center; font-weight:800; }
.pb-user b { display:block; font-size:.88rem; } .pb-user span { color:var(--muted); font-size:.75rem; }

/* Buttons */
.stButton > button, .stLinkButton > a, .stFormSubmitButton > button, [data-testid="stPopover"] button {
  border-radius: 10px; font-weight: 600; border: 1px solid var(--line); background: var(--card); color: var(--text);
  transition: transform .15s, border-color .15s, background .15s; }
.stButton > button:hover, .stLinkButton > a:hover, [data-testid="stPopover"] button:hover { border-color: var(--neon); color: var(--neon); transform: translateY(-1px); }
.stButton > button[kind="primary"], .stFormSubmitButton > button[kind="primary"], .stLinkButton > a[kind="primary"] {
  background: var(--neon); color: #0A0F0A !important; border: 1px solid var(--neon); }
.stButton > button[kind="primary"]:hover, .stFormSubmitButton > button[kind="primary"]:hover, .stLinkButton > a[kind="primary"]:hover {
  background: #C6FF6E; color: #0A0F0A !important; box-shadow: 0 0 24px rgba(182,255,74,.28); }
.stButton > button[kind="primary"] p, .stLinkButton > a[kind="primary"] p { color: #0A0F0A !important; }

/* Inputs */
[data-baseweb="input"], [data-baseweb="select"] > div, [data-baseweb="textarea"], .stTextArea textarea {
  background: var(--bg2) !important; border-color: var(--line) !important; border-radius: 10px !important; }
[data-baseweb="tag"] { background: rgba(182,255,74,.14) !important; color: var(--neon) !important; }
[data-baseweb="tag"] span { color: var(--neon) !important; }

/* Cards (bordered containers) */
div[data-testid="stVerticalBlockBorderWrapper"] { background: var(--card); border: 1px solid var(--line) !important; border-radius: 16px;
  transition: border-color .2s, transform .2s; animation: pbFade .35s ease both; }
div[data-testid="stVerticalBlockBorderWrapper"]:hover { border-color: #3A4A3D !important; }
@keyframes pbFade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

/* Top navbar (landing) */
.pb-nav { display:flex; align-items:center; justify-content:space-between; padding: 6px 0 18px; border-bottom: 1px solid var(--line); margin-bottom: 26px; }
.pb-nav .links { display:flex; gap: 26px; color: var(--muted); font-size: .92rem; }
.pb-nav .links span:hover { color: var(--text); }

/* Hero */
.pb-hero { position:relative; overflow:hidden; border:1px solid var(--line); border-radius: 24px; padding: 64px 56px 56px;
  background: radial-gradient(700px 320px at 85% 0%, rgba(182,255,74,.10), transparent 65%), var(--bg2); }
.pb-hero:before { content:""; position:absolute; inset:0; background-image: linear-gradient(var(--line) 1px, transparent 1px),
  linear-gradient(90deg, var(--line) 1px, transparent 1px); background-size: 44px 44px; opacity:.28;
  mask-image: radial-gradient(ellipse at 70% 20%, #000 10%, transparent 70%); -webkit-mask-image: radial-gradient(ellipse at 70% 20%, #000 10%, transparent 70%); }
.pb-hero > * { position:relative; }
.pb-pill { display:inline-flex; align-items:center; gap:8px; padding:6px 14px; border-radius:999px; border:1px solid var(--line);
  background: var(--card); font-size:.8rem; color: var(--muted); font-weight:600; }
.pb-pill i { width:7px; height:7px; border-radius:50%; background: var(--neon); box-shadow: 0 0 10px var(--neon); animation: pbPulse 2s infinite; }
@keyframes pbPulse { 50% { opacity: .35; } }
.pb-hero h1 { font-size: 3.6rem; line-height: 1.04; margin: 20px 0 16px; font-weight: 800; max-width: 820px; letter-spacing: -.04em; }
.pb-hero h1 em { font-style: normal; color: var(--neon); }
.pb-hero p.sub { color: var(--muted); font-size: 1.15rem; max-width: 620px; margin: 0; }
.pb-metrics { display:flex; gap: 44px; margin-top: 36px; flex-wrap: wrap; }
.pb-metrics b { display:block; font-size: 1.9rem; color: var(--text); font-weight: 800; letter-spacing:-.03em; }
.pb-metrics span { color: var(--muted); font-size: .84rem; }

/* Section headings */
.pb-eyebrow { color: var(--neon); font-weight:700; letter-spacing:.14em; text-transform:uppercase; font-size:.72rem; }
.pb-title { font-size: 1.75rem; font-weight: 800; color: var(--text); margin: 4px 0 4px; letter-spacing: -.03em; }
.pb-sub { color: var(--muted); margin-bottom: 16px; font-size: .98rem; }

/* Stat cards */
.pb-stat { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 18px 20px; height: 100%; }
.pb-stat .top { display:flex; justify-content:space-between; align-items:center; color: var(--muted); font-size: .8rem; font-weight: 600; }
.pb-stat .top .ms { color: var(--neon); font-size: 20px; }
.pb-stat .val { font-size: 2rem; font-weight: 800; margin-top: 8px; letter-spacing: -.03em; }
.pb-stat .hint { color: var(--muted); font-size: .8rem; }

/* Opportunity card */
.pb-card-head { display:flex; gap:12px; align-items:flex-start; }
.pb-ic { width:44px; min-width:44px; height:44px; border-radius:12px; background: var(--card2); border:1px solid var(--line);
  display:flex; align-items:center; justify-content:center; color: var(--neon); font-size: 22px; }
.pb-card-title { font-weight: 700; font-size: 1.02rem; line-height: 1.3; color: var(--text); }
.pb-card-org { color: var(--muted); font-size: .84rem; margin-top: 2px; }
.pb-match { margin-left:auto; text-align:right; min-width: 56px; }
.pb-match b { font-size: 1.15rem; color: var(--neon); }
.pb-match span { display:block; font-size: .66rem; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; }
.pb-chips { display:flex; flex-wrap:wrap; gap:6px; margin: 12px 0 8px; }
.pb-chip { display:inline-flex; align-items:center; gap:4px; padding: 3px 10px; border-radius: 999px; font-size: .74rem; font-weight: 600;
  background: var(--bg2); color: var(--muted); border: 1px solid var(--line); }
.pb-chip .ms { font-size: 14px; }
.pb-chip.neon { color: var(--neon); border-color: rgba(182,255,74,.35); background: rgba(182,255,74,.07); }
.pb-chip.warn { color: #FFC857; border-color: rgba(255,200,87,.35); background: rgba(255,200,87,.07); }
.pb-chip.bad { color: #FF7A7A; border-color: rgba(255,122,122,.35); background: rgba(255,122,122,.07); }
.pb-chip.demo { color: #B9A8FF; border-color: rgba(185,168,255,.35); background: rgba(185,168,255,.07); }
.pb-facts { display:grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; margin: 6px 0 4px; }
.pb-facts div { font-size: .8rem; color: var(--muted); } .pb-facts b { color: var(--text); font-weight: 600; }
.pb-desc { color: #C4CCC6; font-size: .88rem; margin: 6px 0; line-height: 1.5; }
.pb-reason { color: var(--green); font-size: .8rem; }
.pb-meta { color: var(--muted); font-size: .8rem; }
.pb-src { color: var(--muted); font-size: .74rem; margin-top: 6px; }

/* Category tiles */
.pb-cat { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 18px; height: 100%; transition: border-color .2s; }
.pb-cat:hover { border-color: rgba(182,255,74,.5); }
.pb-cat b { display:block; margin-top: 12px; font-size: 1rem; } .pb-cat span { color: var(--muted); font-size: .84rem; }

.pb-feature { background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 22px; height: 100%; }
.pb-feature .num { width: 38px; height: 38px; border-radius: 10px; background: rgba(182,255,74,.1); border:1px solid rgba(182,255,74,.3);
  color: var(--neon); display:flex; align-items:center; justify-content:center; font-weight: 800; font-size: 20px; }
.pb-feature h4 { margin: 14px 0 6px; font-size: 1.02rem; } .pb-feature p { color: var(--muted); font-size: .9rem; margin: 0; line-height: 1.5; }

/* Rows */
.pb-row { display:flex; align-items:center; gap:12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.pb-row:last-child { border-bottom: none; }
.pb-date { min-width: 52px; text-align:center; border-radius: 12px; background: var(--bg2); border:1px solid var(--line); padding: 6px 4px; }
.pb-date b { display:block; color: var(--neon); font-size: 1.1rem; line-height: 1; } .pb-date span { font-size: .66rem; color: var(--muted); text-transform: uppercase; }

/* Banner */
.pb-banner { border: 1px solid var(--line); border-radius: 20px; padding: 26px 28px; background:
  radial-gradient(500px 200px at 100% 0%, rgba(182,255,74,.10), transparent 70%), var(--bg2); display:flex; gap:20px; align-items:center; }
.pb-banner .av { width: 60px; height: 60px; border-radius: 16px; background: var(--neon); color: var(--bg); display:flex; align-items:center;
  justify-content:center; font-weight: 800; font-size: 1.4rem; }
.pb-banner h2 { margin: 0; font-size: 1.55rem; } .pb-banner p { color: var(--muted); margin: 3px 0 0; }

.pb-progress { height: 6px; border-radius: 6px; background: var(--bg2); border:1px solid var(--line); overflow:hidden; }
.pb-progress i { display:block; height:100%; background: var(--neon); }

.pb-col-head { display:flex; justify-content:space-between; font-weight: 700; padding: 9px 12px; border-radius: 10px;
  background: var(--bg2); border: 1px solid var(--line); margin-bottom: 10px; font-size: .88rem; }
.pb-col-head span:last-child { color: var(--neon); }
.pb-empty { text-align:center; padding: 38px 18px; border: 1px dashed var(--line); border-radius: 16px; color: var(--muted); }
.pb-empty .ms { font-size: 36px; color: var(--neon); } .pb-empty b { display:block; color: var(--text); margin: 8px 0 4px; font-size: 1.05rem; }
.pb-notice { background: var(--bg2); border: 1px solid var(--line); color: var(--muted); border-radius: 12px; padding: 10px 14px; font-size: .84rem; }
.pb-footer { display:flex; justify-content:space-between; flex-wrap:wrap; gap: 12px; color: var(--muted); font-size: .84rem;
  margin-top: 48px; padding-top: 22px; border-top: 1px solid var(--line); }
[data-testid="stMetricValue"] { color: var(--text); }
[data-testid="stChatMessage"] { background: var(--card); border: 1px solid var(--line); border-radius: 14px; }
[data-testid="stExpander"] details { background: var(--card); border: 1px solid var(--line) !important; border-radius: 14px; }

@media (max-width: 900px) {
  .pb-hero { padding: 40px 24px; } .pb-hero h1 { font-size: 2.35rem; } .pb-nav .links { display:none; }
  .pb-metrics { gap: 24px; } .pb-banner { flex-direction: column; align-items: flex-start; }
  .pb-facts { grid-template-columns: 1fr; }
}
</style>
"""


def e(v) -> str:
    return html.escape(str(v if v is not None else ""))


def safe_url(url: str | None) -> str:
    url = str(url or "")
    return url if url.startswith("https://") else ""


def icon(name: str, size: int | None = None) -> str:
    style = f' style="font-size:{size}px"' if size else ""
    return f'<span class="ms"{style}>{e(name)}</span>'


def inject_css():
    st.markdown(CSS, unsafe_allow_html=True)


def section(title: str, sub: str = "", eyebrow: str = ""):
    st.markdown(
        (f'<div class="pb-eyebrow">{e(eyebrow)}</div>' if eyebrow else "")
        + f'<div class="pb-title">{e(title)}</div>' + (f'<div class="pb-sub">{e(sub)}</div>' if sub else ""),
        unsafe_allow_html=True,
    )


def stat(label: str, value, hint: str = "", ic: str = "insights"):
    st.markdown(
        f'<div class="pb-stat"><div class="top"><span>{e(label)}</span>{icon(ic)}</div>'
        f'<div class="val">{e(value)}</div><div class="hint">{e(hint)}</div></div>', unsafe_allow_html=True)


def chip(text: str, kind: str = "", ic: str = "") -> str:
    return f'<span class="pb-chip {kind}">{icon(ic) if ic else ""}{e(text)}</span>' if text else ""


def cat_icon(category: str) -> str:
    return f'<div class="pb-ic">{icon(CATEGORY_STYLE.get(category, ("star", ""))[0])}</div>'


def deadline_chip(d: date | None) -> str:
    if not d:
        return chip("Rolling", ic="schedule")
    days = (d - date.today()).days
    if days < 0:
        return chip("Closed", "bad", "event_busy")
    if days <= 7:
        return chip(f"{days}d left" if days else "Closes today", "warn", "timer")
    return chip(f"Due {d:%d %b}", ic="calendar_month")


def verification_badge(o: dict) -> str:
    v = o.get("VERIFICATION") or ""
    src = o.get("SOURCE_NAME") or "source"
    if o.get("IS_DEMO_DATA") or v == "demo":
        return chip("Demo listing", "demo", "science")
    if v == "source_listed":
        return chip(f"Listed on {src}", "neon", "verified")
    if v == "expired":
        return chip("Expired", "bad", "history")
    return chip("Unverified", "warn", "help")


def source_line(o: dict) -> str:
    if o.get("IS_DEMO_DATA"):
        return '<div class="pb-src">Fictional demonstration record</div>'
    checked = o.get("LAST_CHECKED_AT")
    when = f" &middot; updated {checked:%d %b %Y}" if checked else ""
    return f'<div class="pb-src">Source: {e(o.get("SOURCE_NAME"))}{when}</div>'


def empty(title: str, text: str, ic: str = "search_off"):
    st.markdown(f'<div class="pb-empty">{icon(ic)}<b>{e(title)}</b>{e(text)}</div>', unsafe_allow_html=True)


def _facts(o: dict) -> str:
    cat = o.get("CATEGORY")
    pairs = []
    if cat in ("Hackathons", "Competitions"):
        pairs = [("Prize", o.get("STIPEND")), ("Team", o.get("TEAM_SIZE") or "See rules"), ("Mode", o.get("MODE")),
                 ("Themes", (o.get("THEMES") or o.get("TAGS") or "").replace(",", ", ")[:48])]
    elif cat in ("Internships", "Jobs"):
        pairs = [("Pay", o.get("STIPEND") or "Not disclosed"), ("Location", o.get("LOCATION")),
                 ("Skills", (o.get("REQUIRED_SKILLS") or "-").replace(",", ", ")[:48]),
                 ("Eligibility", (o.get("ELIGIBILITY_TEXT") or o.get("ELIGIBLE_EDUCATION") or "").replace(",", ", ")[:48])]
    elif cat == "Scholarships":
        pairs = [("Amount", o.get("STIPEND") or "See source"), ("Eligibility", (o.get("ELIGIBILITY_TEXT")
                 or o.get("ELIGIBLE_EDUCATION") or "").replace(",", ", ")[:48]),
                 ("Min CGPA", o.get("MIN_CGPA") or "None"), ("Mode", o.get("MODE"))]
    else:
        pairs = [("Format", o.get("MODE")), ("Location", o.get("LOCATION")), ("Cost/Reward", o.get("STIPEND") or "-"),
                 ("Topics", (o.get("TAGS") or "").replace(",", ", ")[:48])]
    return '<div class="pb-facts">' + "".join(f"<div>{e(k)}: <b>{e(v)}</b></div>" for k, v in pairs if v) + "</div>"


def opportunity_card(o: dict, key: str, show_desc: bool = False):
    saved = o["OPPORTUNITY_ID"] in state.saved_ids()
    with st.container(border=True):
        match = (f'<div class="pb-match"><b>{int(o["MATCH"])}%</b><span>match</span></div>'
                 if o.get("MATCH") is not None else "")
        chips = [deadline_chip(o.get("DEADLINE")), chip(CATEGORY_STYLE.get(o["CATEGORY"], ("", o["CATEGORY"]))[1]),
                 verification_badge(o)]
        if o.get("ELIGIBLE") is True:
            chips.append(chip("Eligible", "neon", "check_circle"))
        elif o.get("ELIGIBLE") is False:
            chips.append(chip("Check eligibility", "warn", "info"))
        body = (f'<div class="pb-card-head">{cat_icon(o["CATEGORY"])}<div style="flex:1;min-width:0">'
                f'<div class="pb-card-title">{e(o["TITLE"])}</div><div class="pb-card-org">{e(o["ORGANIZATION"])}</div>'
                f'</div>{match}</div><div class="pb-chips">{"".join(chips)}</div>{_facts(o)}')
        if show_desc and o.get("DESCRIPTION"):
            body += f'<div class="pb-desc">{e(str(o["DESCRIPTION"])[:180])}</div>'
        if o.get("REASONS"):
            body += "".join(f'<div class="pb-reason">{icon("check", 14)} {e(r)}</div>' for r in o["REASONS"][:2])
        st.markdown(body + source_line(o), unsafe_allow_html=True)
        st.button("View details", key=f"{key}_v", on_click=state.go, args=(None, o["OPPORTUNITY_ID"]),
                  width="stretch", type="primary")
        c2, c3 = st.columns(2)
        c2.button("Saved" if saved else "Save", key=f"{key}_s", on_click=state.toggle_save, args=(o["OPPORTUNITY_ID"],),
                  icon=":material/bookmark_added:" if saved else ":material/bookmark_add:", width="stretch")
        c3.button("Track", key=f"{key}_t", on_click=state.track, args=(o["OPPORTUNITY_ID"],),
                  icon=":material/add_task:", width="stretch")


def grid(items: list[dict], key: str, cols: int = 2, **kw):
    for i in range(0, len(items), cols):
        row = st.columns(cols)
        for j, o in enumerate(items[i:i + cols]):
            with row[j]:
                opportunity_card(o, f"{key}_{i + j}_{o['OPPORTUNITY_ID']}", **kw)


def paginate(items: list, key: str, page_size: int) -> list:
    pages = max(1, -(-len(items) // page_size))
    pk = f"{key}_page"
    st.session_state.setdefault(pk, 1)
    st.session_state[pk] = min(max(1, st.session_state[pk]), pages)
    start = (st.session_state[pk] - 1) * page_size
    return items[start:start + page_size], pages


def pager(key: str, pages: int, total: int):
    if pages <= 1:
        return
    pk = f"{key}_page"
    cur = st.session_state[pk]
    c1, c2, c3 = st.columns([1, 2, 1])
    c1.button("Previous", key=f"{key}_prev", disabled=cur <= 1, width="stretch", icon=":material/chevron_left:",
              on_click=lambda: st.session_state.update({pk: cur - 1}))
    c2.markdown(f"<div style='text-align:center;padding-top:8px' class='pb-meta'>Page <b style='color:#fff'>{cur}</b> of "
                f"{pages} &middot; {total} opportunities</div>", unsafe_allow_html=True)
    c3.button("Next", key=f"{key}_next", disabled=cur >= pages, width="stretch", icon=":material/chevron_right:",
              on_click=lambda: st.session_state.update({pk: cur + 1}))


def deadline_rows(items: list[dict]) -> str:
    rows = []
    for o in items:
        d = o["DEADLINE"]
        rows.append(
            f'<div class="pb-row"><div class="pb-date"><b>{d:%d}</b><span>{d:%b}</span></div>'
            f'<div style="flex:1;min-width:0"><div class="pb-card-title" style="font-size:.9rem">{e(o["TITLE"])}</div>'
            f'<div class="pb-meta">{e(CATEGORY_STYLE.get(o["CATEGORY"], ("", o["CATEGORY"]))[1])} &middot; '
            f'{e(o["ORGANIZATION"])}</div></div>{deadline_chip(d)}</div>')
    return "".join(rows)


def progress(pct: float) -> str:
    return f'<div class="pb-progress"><i style="width:{max(0, min(100, pct)):.0f}%"></i></div>'


def demo_notice():
    st.markdown('<div class="pb-notice">Listings marked <b>Demo listing</b> are fictional examples. All other listings '
                'come from public sources and link to the original page - always confirm details on the official site '
                'before applying.</div>', unsafe_allow_html=True)
