"""Reusable UI components and the PathBridge theme.

All dynamic text is passed through html.escape before being rendered as HTML.
"""
from __future__ import annotations

import html
from datetime import date

import streamlit as st

from frontend import state

NAVY = "#0A1A3F"
BLUE = "#2F6BFF"
CYAN = "#00C2FF"

CATEGORY_STYLE = {
    "Hackathons": ("#7C5CFF", "HK"),
    "Internships": ("#2F6BFF", "IN"),
    "Jobs": ("#00A3FF", "JB"),
    "Scholarships": ("#00B894", "SC"),
    "Events": ("#FF8A3D", "EV"),
    "Courses and Certifications": ("#E84393", "CC"),
    "Mentorship Programs": ("#13C2C2", "MP"),
}

CSS = """
<style>
:root { --navy:#0A1A3F; --navy2:#0F2557; --blue:#2F6BFF; --cyan:#00C2FF; --ink:#0B1533; --muted:#5B6B8C;
        --line:#E3E9F5; --bg:#F5F8FF; }
html, body, [class*="css"], .stApp { font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif; }
.stApp { background: var(--bg); }
.block-container { padding-top: 1.6rem; padding-bottom: 3rem; max-width: 1240px; }
h1, h2, h3 { color: var(--ink); letter-spacing: -0.02em; }

/* Sidebar */
section[data-testid="stSidebar"] { background: linear-gradient(180deg, #0A1A3F 0%, #0F2557 100%); }
section[data-testid="stSidebar"] * { color: #DCE6FF !important; }
section[data-testid="stSidebar"] [data-baseweb="select"] > div { background: rgba(255,255,255,.08) !important; border-color: rgba(255,255,255,.2) !important; }
section[data-testid="stSidebar"] [data-baseweb="select"] * { color: #FFFFFF !important; }
section[data-testid="stSidebar"] div[role="radiogroup"] label { padding: 8px 12px; border-radius: 10px; margin-bottom: 2px;
        transition: background .15s; width: 100%; }
section[data-testid="stSidebar"] div[role="radiogroup"] label:hover { background: rgba(47,107,255,.18); }
section[data-testid="stSidebar"] div[role="radiogroup"] label:has(input:checked) { background: linear-gradient(90deg, rgba(47,107,255,.55), rgba(0,194,255,.25)); }
section[data-testid="stSidebar"] div[role="radiogroup"] label > div:first-child { display: none; }
.pb-brand { display:flex; align-items:center; gap:10px; font-weight:800; font-size:1.35rem; color:#fff !important; margin: 4px 0 18px; }
.pb-logo { width:34px; height:34px; border-radius:10px; background: linear-gradient(135deg, var(--blue), var(--cyan));
        display:flex; align-items:center; justify-content:center; font-weight:900; color:#fff !important; box-shadow: 0 6px 18px rgba(0,194,255,.35); }

/* Buttons */
.stButton > button, .stLinkButton > a, .stFormSubmitButton > button { border-radius: 10px; font-weight: 600; border: 1px solid var(--line); transition: all .15s; }
.stButton > button[kind="primary"], .stFormSubmitButton > button[kind="primary"] { background: linear-gradient(90deg, var(--blue), #4F8BFF); border: none; color:#fff; box-shadow: 0 6px 16px rgba(47,107,255,.28); }
.stButton > button:not([kind="primary"]), .stLinkButton > a, [data-testid="stPopover"] button { background:#fff !important; color: var(--ink) !important; }
.stButton > button:hover { transform: translateY(-1px); border-color: var(--blue); }
section[data-testid="stSidebar"] .stButton > button:not([kind="primary"]) { background: rgba(255,255,255,.08) !important; color:#fff !important; }

/* Bordered containers -> cards */
div[data-testid="stVerticalBlockBorderWrapper"]:has(> div > div > div > div .pb-card-marker),
div[data-testid="stVerticalBlockBorderWrapper"] { border-radius: 16px; }
div[data-testid="stVerticalBlockBorderWrapper"] { background: #fff; border-color: var(--line) !important; box-shadow: 0 2px 10px rgba(16,37,87,.05); transition: box-shadow .2s, transform .2s; }
div[data-testid="stVerticalBlockBorderWrapper"]:hover { box-shadow: 0 10px 28px rgba(16,37,87,.10); }

/* Hero */
.pb-hero { position:relative; overflow:hidden; border-radius: 24px; padding: 56px 48px; color:#fff;
        background: radial-gradient(1200px 400px at 85% -10%, rgba(0,194,255,.45), transparent 60%),
                    radial-gradient(800px 380px at -10% 120%, rgba(47,107,255,.55), transparent 60%),
                    linear-gradient(135deg, #07122E 0%, #0A1A3F 45%, #102A6B 100%);
        box-shadow: 0 24px 60px rgba(10,26,63,.35); }
.pb-hero h1 { color:#fff; font-size: 3.1rem; line-height:1.08; margin: 14px 0 12px; font-weight: 800; }
.pb-hero h1 span { background: linear-gradient(90deg, #6EA8FF, var(--cyan)); -webkit-background-clip:text; background-clip:text; color: transparent; }
.pb-hero p { color:#C9D6F5; font-size:1.13rem; max-width: 640px; }
.pb-pill { display:inline-block; padding:6px 14px; border-radius: 999px; background: rgba(255,255,255,.1); border:1px solid rgba(255,255,255,.2);
        font-size:.82rem; color:#DCE6FF; font-weight:600; }
.pb-hero-stats { display:flex; gap: 36px; margin-top: 28px; flex-wrap: wrap; }
.pb-hero-stats div b { display:block; font-size:1.8rem; color:#fff; }
.pb-hero-stats div span { color:#9FB3E0; font-size:.85rem; }
.pb-orb { position:absolute; right:48px; top:48px; width:260px; height:260px; border-radius:50%;
        background: conic-gradient(from 180deg, rgba(0,194,255,.0), rgba(0,194,255,.55), rgba(47,107,255,.0));
        filter: blur(2px); opacity:.55; animation: spin 14s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* Sections */
.pb-eyebrow { color: var(--blue); font-weight:700; letter-spacing:.12em; text-transform:uppercase; font-size:.75rem; }
.pb-section-title { font-size:1.7rem; font-weight:800; color:var(--ink); margin: 2px 0 4px; letter-spacing:-.02em; }
.pb-section-sub { color: var(--muted); margin-bottom: 14px; }

/* Stat cards */
.pb-stat { background:#fff; border:1px solid var(--line); border-radius:16px; padding:18px 20px; box-shadow: 0 2px 10px rgba(16,37,87,.05); height:100%; }
.pb-stat .lbl { color: var(--muted); font-size:.82rem; font-weight:600; text-transform:uppercase; letter-spacing:.06em; }
.pb-stat .val { font-size: 2rem; font-weight: 800; color: var(--ink); margin-top: 4px; }
.pb-stat .sub { color: var(--muted); font-size:.85rem; }
.pb-stat .bar { height:4px; border-radius:4px; background: linear-gradient(90deg, var(--blue), var(--cyan)); margin-bottom:12px; width:44px; }

/* Opportunity card */
.pb-opp-head { display:flex; gap:12px; align-items:flex-start; }
.pb-ic { min-width:42px; width:42px; height:42px; border-radius:12px; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:800; font-size:.8rem; }
.pb-opp-title { font-weight:750; font-size:1.05rem; color:var(--ink); line-height:1.3; }
.pb-opp-org { color: var(--muted); font-size:.86rem; }
.pb-chips { display:flex; flex-wrap:wrap; gap:6px; margin:10px 0 6px; }
.pb-chip { padding:3px 10px; border-radius:999px; font-size:.75rem; font-weight:600; background:#EEF3FF; color:#2F4A8A; border:1px solid #DDE6FB; }
.pb-chip.blue { background: rgba(47,107,255,.1); color: var(--blue); border-color: rgba(47,107,255,.25); }
.pb-chip.green { background:#E7F8F1; color:#0B8A5F; border-color:#BFEBD9; }
.pb-chip.red { background:#FDECEC; color:#C0392B; border-color:#F6C9C4; }
.pb-chip.amber { background:#FFF4E5; color:#B76E00; border-color:#FFE0B2; }
.pb-chip.demo { background:#F3F0FF; color:#5B3FD6; border-color:#DDD3FF; }
.pb-match { margin-left:auto; text-align:right; }
.pb-match b { font-size:1.25rem; color: var(--blue); }
.pb-match span { display:block; font-size:.7rem; color: var(--muted); text-transform:uppercase; letter-spacing:.06em; }
.pb-desc { color:#3B4A6B; font-size:.9rem; margin: 6px 0; }
.pb-reason { color:#0B8A5F; font-size:.82rem; }
.pb-meta { color: var(--muted); font-size:.82rem; }

/* Category tiles */
.pb-cat { background:#fff; border:1px solid var(--line); border-radius:16px; padding:16px; height: 100%; }
.pb-cat b { display:block; color:var(--ink); margin-top:10px; }
.pb-cat span { color:var(--muted); font-size:.85rem; }

/* Feature/how cards */
.pb-feature { background:#fff; border:1px solid var(--line); border-radius:18px; padding:22px; height:100%; }
.pb-feature .num { width:36px; height:36px; border-radius:10px; background:linear-gradient(135deg,var(--blue),var(--cyan)); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800; }
.pb-feature h4 { margin:12px 0 6px; color:var(--ink); }
.pb-feature p { color:var(--muted); font-size:.92rem; margin:0; }

/* Timeline / deadline rows */
.pb-row { display:flex; align-items:center; gap:12px; padding:10px 0; border-bottom:1px dashed var(--line); }
.pb-row:last-child { border-bottom:none; }
.pb-date { min-width:54px; text-align:center; border-radius:12px; background:#EEF3FF; padding:6px 4px; }
.pb-date b { display:block; color:var(--navy); font-size:1.1rem; line-height:1; }
.pb-date span { font-size:.7rem; color:var(--muted); text-transform:uppercase; }
.pb-phase { border-left: 3px solid var(--blue); padding: 4px 0 4px 18px; margin-bottom: 6px; }

/* Profile banner */
.pb-banner { border-radius:20px; padding:26px 28px; color:#fff; background: linear-gradient(120deg,#0A1A3F,#163A8F 60%,#1F6BFF);
        display:flex; align-items:center; gap:20px; box-shadow: 0 16px 40px rgba(10,26,63,.25); }
.pb-avatar { width:64px; height:64px; border-radius:18px; background: linear-gradient(135deg,var(--cyan),var(--blue)); display:flex; align-items:center; justify-content:center; font-weight:800; font-size:1.4rem; }
.pb-banner h2 { color:#fff; margin:0; font-size:1.5rem; }
.pb-banner p { color:#C9D6F5; margin:2px 0 0; }

/* Kanban */
.pb-col-head { font-weight:700; color:var(--ink); padding:8px 12px; border-radius:10px; background:#fff; border:1px solid var(--line); margin-bottom:10px; display:flex; justify-content:space-between; }

.pb-notice { background:#F3F0FF; border:1px solid #DDD3FF; color:#4B36B5; border-radius:12px; padding:10px 14px; font-size:.86rem; }
.pb-footer { text-align:center; color:var(--muted); font-size:.85rem; margin-top:36px; }

@media (max-width: 760px) {
  .pb-hero { padding: 34px 22px; }
  .pb-hero h1 { font-size: 2.1rem; }
  .pb-orb { display:none; }
  .pb-banner { flex-direction: column; align-items:flex-start; }
}
</style>
"""


def e(v) -> str:
    return html.escape(str(v if v is not None else ""))


def inject_css():
    st.markdown(CSS, unsafe_allow_html=True)


def section(title: str, sub: str = "", eyebrow: str = ""):
    st.markdown(
        (f'<div class="pb-eyebrow">{e(eyebrow)}</div>' if eyebrow else "")
        + f'<div class="pb-section-title">{e(title)}</div>'
        + (f'<div class="pb-section-sub">{e(sub)}</div>' if sub else ""),
        unsafe_allow_html=True,
    )


def stat(label: str, value, sub: str = ""):
    st.markdown(
        f'<div class="pb-stat"><div class="bar"></div><div class="lbl">{e(label)}</div>'
        f'<div class="val">{e(value)}</div><div class="sub">{e(sub)}</div></div>',
        unsafe_allow_html=True,
    )


def chip(text: str, kind: str = "") -> str:
    return f'<span class="pb-chip {kind}">{e(text)}</span>'


def cat_icon(category: str) -> str:
    color, abbr = CATEGORY_STYLE.get(category, (BLUE, "PB"))
    return f'<div class="pb-ic" style="background:{color}">{abbr}</div>'


def deadline_chip(d: date | None) -> str:
    if not d:
        return chip("Rolling")
    days = (d - date.today()).days
    if days < 0:
        return chip("Closed", "red")
    if days <= 14:
        return chip(f"{days}d left", "amber")
    return chip(f"Due {d:%d %b %Y}", "blue")


def demo_notice():
    st.markdown(
        '<div class="pb-notice"><b>Demonstration data.</b> All opportunities in this build are fictional records '
        "created for the hackathon demo. Organizations are invented and links point to example.com.</div>",
        unsafe_allow_html=True,
    )


def opportunity_card(o: dict, key: str, show_desc: bool = True, compact: bool = False):
    saved = o["OPPORTUNITY_ID"] in state.saved_ids()
    with st.container(border=True):
        match = (
            f'<div class="pb-match"><b>{int(o["MATCH"])}%</b><span>match</span></div>' if o.get("MATCH") is not None else ""
        )
        where = o.get("MODE") or ""
        if o.get("LOCATION") and o.get("LOCATION") != where:
            where = f"{where} · {o['LOCATION']}" if where else o["LOCATION"]
        chips = [chip(o["CATEGORY"], "blue"), deadline_chip(o.get("DEADLINE")), chip(where)]
        if o.get("ELIGIBLE") is True:
            chips.append(chip("Eligible", "green"))
        elif o.get("ELIGIBLE") is False:
            chips.append(chip("Check eligibility", "red"))
        if o.get("IS_DEMO_DATA", True):
            chips.append(chip("Demo data", "demo"))
        body = (
            f'<div class="pb-opp-head">{cat_icon(o["CATEGORY"])}<div><div class="pb-opp-title">{e(o["TITLE"])}</div>'
            f'<div class="pb-opp-org">{e(o["ORGANIZATION"])} &middot; {e(o.get("STIPEND"))}</div></div>{match}</div>'
            f'<div class="pb-chips">{"".join(chips)}</div>'
        )
        if show_desc and not compact:
            body += f'<div class="pb-desc">{e(o.get("DESCRIPTION"))}</div>'
        if o.get("REASONS") and not compact:
            body += "".join(f'<div class="pb-reason">&#10003; {e(r)}</div>' for r in o["REASONS"][:2])
        st.markdown(body, unsafe_allow_html=True)
        c1, c2, c3 = st.columns([1.2, 1, 1])
        c1.button("Details", key=f"{key}_v", on_click=state.go, args=("Discover", o["OPPORTUNITY_ID"]),
                  width="stretch", type="primary")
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


def deadline_rows(items: list[dict]) -> str:
    rows = []
    for o in items:
        d = o["DEADLINE"]
        rows.append(
            f'<div class="pb-row"><div class="pb-date"><b>{d:%d}</b><span>{d:%b}</span></div>'
            f'<div style="flex:1"><div class="pb-opp-title" style="font-size:.95rem">{e(o["TITLE"])}</div>'
            f'<div class="pb-meta">{e(o["CATEGORY"])} &middot; {e(o["ORGANIZATION"])}</div></div>'
            f'{deadline_chip(d)}</div>'
        )
    return "".join(rows)
