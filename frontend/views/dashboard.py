from __future__ import annotations

from collections import Counter
from datetime import date

import streamlit as st

from ai_engine.recommender import recommend
from components import ui
from config import settings
from frontend import state


def profile_banner(s: dict):
    initials = "".join(p[0] for p in str(s.get("FULL_NAME", "?")).replace("(Demo)", "").split()[:2]).upper()
    st.markdown(
        f'<div class="pb-banner"><div class="pb-avatar">{ui.e(initials)}</div><div style="flex:1">'
        f'<h2>Welcome back, {ui.e(str(s.get("FULL_NAME", "")).split()[0])}</h2>'
        f'<p>{ui.e(s.get("EDUCATION_LEVEL"))} &middot; {ui.e(s.get("FIELD_OF_STUDY"))} &middot; {ui.e(s.get("INSTITUTION"))} '
        f'&middot; Class of {ui.e(s.get("GRADUATION_YEAR"))} &middot; CGPA {ui.e(s.get("CGPA"))}</p>'
        f'<p style="margin-top:6px"><b>Goal:</b> {ui.e(s.get("CAREER_GOAL"))}</p></div></div>',
        unsafe_allow_html=True,
    )


def render():
    s = state.current_student()
    opps = state.opportunities()
    today = date.today()
    recs_all = recommend(s, opps, k=len(opps), today=today)
    saved = state.saved_ids()
    apps = state.applications()

    profile_banner(s)
    st.write("")
    c = st.columns(4)
    with c[0]:
        ui.stat("Eligible matches", len(recs_all), f"of {sum(1 for o in opps if o['DEADLINE'] >= today)} open")
    with c[1]:
        avg = round(sum(o["MATCH"] for o in recs_all[:5]) / max(1, len(recs_all[:5])))
        ui.stat("Top-5 match score", f"{avg}%", "profile fit")
    with c[2]:
        ui.stat("Saved", len(saved), "opportunities")
    with c[3]:
        active = sum(1 for a in apps if a["STATUS"] not in ("Rejected",))
        ui.stat("Applications", active, f"{sum(1 for a in apps if a['STATUS'] == 'Interview')} in interview")

    st.write("")
    left, right = st.columns([1.75, 1])
    with left:
        ui.section("Recommended for you", "Ranked by skills, interests, goal and eligibility.", "AI matches")
        ui.grid(recs_all[:4], "dash_rec", cols=2, show_desc=False)
        st.button("See all recommendations", on_click=state.go, args=("Discover",),
                  kwargs={"f_sort": "Best match", "f_eligible": True}, icon=":material/arrow_forward:")
    with right:
        ui.section("Upcoming deadlines", eyebrow="Next 45 days")
        tracked = {a["OPPORTUNITY_ID"] for a in apps} | set(saved)
        pool = [o for o in opps if o["OPPORTUNITY_ID"] in tracked] + recs_all[:6]
        seen, upcoming = set(), []
        for o in sorted(pool, key=lambda o: o["DEADLINE"]):
            if o["OPPORTUNITY_ID"] not in seen and 0 <= (o["DEADLINE"] - today).days <= 45:
                seen.add(o["OPPORTUNITY_ID"])
                upcoming.append(o)
        with st.container(border=True):
            if upcoming:
                st.markdown(ui.deadline_rows(upcoming[:6]), unsafe_allow_html=True)
            else:
                st.caption("No deadlines in the next 45 days.")

        ui.section("Application progress", eyebrow="Tracker")
        with st.container(border=True):
            counts = Counter(a["STATUS"] for a in apps)
            if not apps:
                st.caption("No applications yet. Click **Track** on any opportunity.")
            for status in settings.APPLICATION_STATUSES:
                n = counts.get(status, 0)
                st.markdown(f"**{status}** &nbsp; {n}")
                st.progress(n / max(1, len(apps)))
            st.button("Open tracker", on_click=state.go, args=("Applications",), width="stretch")

        ui.section("Saved", eyebrow="Shortlist")
        with st.container(border=True):
            if not saved:
                st.caption("Nothing saved yet.")
            for oid in saved[:4]:
                o = state.opp_by_id(oid)
                if o:
                    st.button(o["TITLE"], key=f"dash_sv_{oid}", on_click=state.go, args=("Discover", oid),
                              width="stretch", icon=":material/bookmark:")
