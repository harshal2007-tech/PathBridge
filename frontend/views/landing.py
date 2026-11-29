from __future__ import annotations

from collections import Counter
from datetime import date

import streamlit as st

from collectors.sources import LINK_ONLY_SOURCES
from components import ui
from config import settings
from database.seed_data import CATEGORIES
from frontend import state

CATEGORY_PAGE = {"Hackathons": "Hackathons", "Internships": "Internships", "Jobs": "Jobs", "Scholarships": "Scholarships",
                 "Events": "Events & Courses", "Competitions": "Hackathons", "Courses and Certifications": "Events & Courses",
                 "Mentorship Programs": "Mentorship"}


def navbar():
    c1, c2, c3, c4 = st.columns([3, 4, 1.1, 1.3], vertical_alignment="center")
    c1.markdown(f'<div class="pb-brand" style="margin:0"><div class="pb-logo">{ui.icon("conversion_path")}</div>PathBridge</div>',
                unsafe_allow_html=True)
    c2.markdown('<div class="pb-nav" style="border:none;margin:0;padding:0"><div class="links"><span>Hackathons</span>'
                '<span>Internships</span><span>Scholarships</span><span>Events</span><span>Interview Prep</span></div></div>',
                unsafe_allow_html=True)
    if state.signed_in():
        c4.button("Open dashboard", type="primary", on_click=state.go, args=("Dashboard",), width="stretch")
    else:
        c3.button("Sign in", on_click=state.go, args=("Profile",), kwargs={"auth_mode": "signin"}, width="stretch")
        c4.button("Get started", type="primary", on_click=state.go, args=("Profile",), kwargs={"auth_mode": "register"},
                  width="stretch")
    st.markdown('<div style="border-bottom:1px solid #28342B;margin:10px 0 24px"></div>', unsafe_allow_html=True)


def render():
    opps = state.opportunities()
    today = date.today()
    open_opps = [o for o in opps if o["DEADLINE"] and o["DEADLINE"] >= today]
    counts = Counter(o["CATEGORY"] for o in open_opps)
    sources = {o["SOURCE_NAME"] for o in open_opps if not o.get("IS_DEMO_DATA") and o.get("SOURCE_NAME")}
    orgs = len({o["ORGANIZATION"] for o in open_opps})

    navbar()
    st.markdown(
        f"""<div class="pb-hero">
  <span class="pb-pill"><i></i>{len(open_opps)} open opportunities updated from public sources</span>
  <h1>Find Opportunities.<br><em>Build Your Future.</em></h1>
  <p class="sub">Your gateway to hackathons, internships, scholarships, jobs, and career opportunities.</p>
  <div class="pb-metrics">
    <div><b>{len(open_opps)}</b><span>Open opportunities</span></div>
    <div><b>{orgs}</b><span>Organizations</span></div>
    <div><b>{len(CATEGORIES)}</b><span>Categories</span></div>
    <div><b>{max(len(sources), 1)}</b><span>Live sources</span></div>
  </div></div>""", unsafe_allow_html=True)
    st.write("")
    b1, b2, b3, _ = st.columns([1.3, 1.3, 1.3, 2.5])
    b1.button("Explore opportunities", type="primary", on_click=state.go, args=("Explore",), width="stretch",
              icon=":material/travel_explore:")
    b2.button("Browse hackathons", on_click=state.go, args=("Hackathons",), width="stretch", icon=":material/code:")
    b3.button("Find scholarships", on_click=state.go, args=("Scholarships",), width="stretch", icon=":material/school:")

    st.write("")
    ui.section("Browse by category", "Every kind of opportunity a student needs, in one place.", "Categories")
    cols = st.columns(4)
    for i, cat in enumerate(CATEGORIES):
        with cols[i % 4]:
            st.markdown(f'<div class="pb-cat">{ui.cat_icon(cat)}<b>{ui.e(cat)}</b>'
                        f'<span>{counts.get(cat, 0)} open</span></div>', unsafe_allow_html=True)
            st.button("Browse", key=f"cat_{i}", on_click=state.go, args=(CATEGORY_PAGE[cat],),
                      kwargs={"f_categories": [cat] if CATEGORY_PAGE[cat] == "Explore" else []}, width="stretch")

    st.write("")
    ui.section("Featured opportunities", "Closing soon from trusted public listings.", "Featured")
    real = [o for o in open_opps if not o.get("IS_DEMO_DATA")] or open_opps
    picked, seen = [], set()
    for o in sorted(real, key=lambda o: o["DEADLINE"]):
        if o["CATEGORY"] not in seen or len(seen) >= 6:
            picked.append(o)
            seen.add(o["CATEGORY"])
        if len(picked) == 6:
            break
    if picked:
        ui.grid(picked, "feat", cols=3)
    else:
        ui.empty("No open opportunities yet", "New listings appear here after the next data refresh.")

    st.write("")
    ui.section("Why students use PathBridge", eyebrow="Benefits")
    feats = [("hub", "One place for everything", "Hackathons, internships, jobs, scholarships, events and mentorship - no more hunting across dozens of sites."),
             ("verified", "Source transparency", "Every listing shows where it came from and when it was last updated, with a link to the official page."),
             ("rule", "Eligibility at a glance", "Know whether you qualify before you spend hours on an application."),
             ("view_kanban", "Track every application", "Save opportunities and move applications from Interested to Selected.")]
    cols = st.columns(4)
    for col, (ic, t, d) in zip(cols, feats):
        col.markdown(f'<div class="pb-feature"><div class="num">{ui.icon(ic)}</div><h4>{t}</h4><p>{d}</p></div>',
                     unsafe_allow_html=True)

    st.write("")
    ui.section("How it works", eyebrow="Workflow")
    steps = [("1", "Create your profile", "Add your college, degree, skills and goals."),
             ("2", "Discover", "Search and filter opportunities matched to you."),
             ("3", "Check eligibility", "See exactly which requirements you meet."),
             ("4", "Apply and track", "Apply on the official site and track progress here.")]
    cols = st.columns(4)
    for col, (n, t, d) in zip(cols, steps):
        col.markdown(f'<div class="pb-feature"><div class="num">{n}</div><h4>{t}</h4><p>{d}</p></div>', unsafe_allow_html=True)

    st.write("")
    names = sorted(sources) + [s["name"] for s in LINK_ONLY_SOURCES[:3]]
    st.markdown('<div class="pb-notice"><b style="color:#fff">Sources:</b> ' + ui.e(" · ".join(names)) +
                '. PathBridge links to original listings; apply on the official site.</div>', unsafe_allow_html=True)
    st.markdown(f'<div class="pb-footer"><span><b style="color:#fff">{settings.APP_NAME}</b> &middot; {settings.TAGLINE}</span>'
                '<span>Hackathons &middot; Internships &middot; Jobs &middot; Scholarships &middot; Events</span>'
                '<span>&copy; 2026 PathBridge</span></div>', unsafe_allow_html=True)
