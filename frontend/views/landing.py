from __future__ import annotations

from collections import Counter

import streamlit as st

from components import ui
from config import settings
from database.seed_data import CATEGORIES
from frontend import state


def render():
    opps = state.opportunities()
    counts = Counter(o["CATEGORY"] for o in opps)
    orgs = len({o["ORGANIZATION"] for o in opps})
    st.markdown(
        f"""
<div class="pb-hero">
  <div class="pb-orb"></div>
  <span class="pb-pill">Built on Snowflake &middot; Powered by Cortex AI</span>
  <h1>Your bridge to every<br><span>career opportunity.</span></h1>
  <p>PathBridge brings hackathons, internships, jobs, scholarships, events, courses and mentorship into one
  intelligent platform - matched to your skills, checked against eligibility, and guided by an AI career assistant.</p>
  <div class="pb-hero-stats">
    <div><b>{len(opps)}</b><span>Curated opportunities</span></div>
    <div><b>{len(CATEGORIES)}</b><span>Opportunity categories</span></div>
    <div><b>{orgs}</b><span>Partner organizations</span></div>
    <div><b>AI</b><span>Grounded recommendations</span></div>
  </div>
</div>""",
        unsafe_allow_html=True,
    )
    st.write("")
    c1, c2, c3, _ = st.columns([1.2, 1.2, 1.2, 2])
    c1.button("Explore opportunities", type="primary", on_click=state.go, args=("Discover",), width="stretch",
              icon=":material/travel_explore:")
    c2.button("Open my dashboard", on_click=state.go, args=("Dashboard",), width="stretch",
              icon=":material/space_dashboard:")
    c3.button("Ask PathBridge AI", on_click=state.go, args=("AI Assistant",), width="stretch",
              icon=":material/auto_awesome:")

    st.write("")
    ui.section("Explore by category", "Seven opportunity types, one search.", "Discover")
    cols = st.columns(4)
    for i, cat in enumerate(CATEGORIES):
        with cols[i % 4]:
            st.markdown(
                f'<div class="pb-cat">{ui.cat_icon(cat)}<b>{ui.e(cat)}</b><span>{counts.get(cat, 0)} open listings</span></div>',
                unsafe_allow_html=True,
            )
            st.button(f"Browse {cat.split()[0].lower()}", key=f"cat_{i}", on_click=state.go, args=("Discover",),
                      kwargs={"f_categories": [cat]}, width="stretch")
    with cols[3]:
        st.markdown(
            '<div class="pb-cat" style="background:linear-gradient(135deg,#0A1A3F,#1F4FD1);border:none">'
            '<div class="pb-ic" style="background:rgba(255,255,255,.15)">AI</div>'
            '<b style="color:#fff">Not sure where to start?</b><span style="color:#C9D6F5">Let AI match you.</span></div>',
            unsafe_allow_html=True,
        )
        st.button("Get my matches", key="cat_ai", on_click=state.go, args=("Dashboard",), width="stretch", type="primary")

    st.write("")
    ui.section("How PathBridge works", "From profile to offer in four steps.", "Workflow")
    steps = [
        ("1", "Build your profile", "Education, skills, interests and goals power every recommendation."),
        ("2", "Get matched", "An explainable engine scores each opportunity against your profile."),
        ("3", "Check eligibility", "Instant checks for education, CGPA, graduation year and deadlines."),
        ("4", "Track and grow", "Save, track applications, and follow a personalized career roadmap."),
    ]
    cols = st.columns(4)
    for col, (n, t, d) in zip(cols, steps):
        col.markdown(f'<div class="pb-feature"><div class="num">{n}</div><h4>{t}</h4><p>{d}</p></div>',
                     unsafe_allow_html=True)

    st.write("")
    ui.section("Why students choose PathBridge", eyebrow="Platform")
    feats = [
        ("AI", "Cortex AI career assistant", "Ask in plain language. Answers cite real PathBridge records - no invented listings."),
        ("DB", "Snowflake-native", "Profiles, saves and applications persist in Snowflake with parameterized queries."),
        ("OK", "Eligibility first", "Know whether you qualify before you spend hours on an application."),
    ]
    cols = st.columns(3)
    for col, (n, t, d) in zip(cols, feats):
        col.markdown(f'<div class="pb-feature"><div class="num">{n}</div><h4>{t}</h4><p>{d}</p></div>',
                     unsafe_allow_html=True)
    st.write("")
    ui.demo_notice()
    st.markdown(f'<div class="pb-footer">{settings.APP_NAME} &middot; {settings.TAGLINE} &middot; Pune Hacks 2026</div>',
                unsafe_allow_html=True)
