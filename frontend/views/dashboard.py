from __future__ import annotations

from collections import Counter
from datetime import date

import streamlit as st

from ai_engine.recommender import recommend
from components import ui
from config import settings
from frontend import state
from frontend.views.pages import profile_completion


def render():
    s = state.current_student()
    opps = state.opportunities()
    today = date.today()
    recs = recommend(s, opps, k=len(opps), today=today)
    saved = state.saved_ids()
    apps = state.applications()
    open_n = sum(1 for o in opps if o["DEADLINE"] and o["DEADLINE"] >= today)
    first = str(s.get("FULL_NAME") or "there").replace("(Demo)", "").split()[0]
    initials = "".join(p[0] for p in str(s.get("FULL_NAME") or "S").replace("(Demo)", "").split()[:2]).upper()
    pct, missing = profile_completion(s)
    edu = " Â· ".join(str(x) for x in (s.get("DEGREE") or s.get("EDUCATION_LEVEL"), s.get("BRANCH") or s.get("FIELD_OF_STUDY"),
                                      s.get("INSTITUTION")) if x)
    st.markdown(
        f'<div class="pb-banner"><div class="av">{ui.e(initials)}</div><div style="flex:1">'
        f'<h2>Welcome back, {ui.e(first)}</h2><p>{ui.e(edu or "Complete your profile to unlock better matches")}</p>'
        f'<p style="margin-top:4px">{ui.e(s.get("CAREER_GOAL") or "")}</p></div>'
        f'<div style="min-width:180px"><div class="pb-meta">Profile {pct}% complete</div>{ui.progress(pct)}</div></div>',
        unsafe_allow_html=True)
    if pct < 80:
        st.button(f"Complete your profile ({', '.join(missing[:3])} missing)", on_click=state.go, args=("Profile",),
                  icon=":material/edit:")
    st.write("")
    c = st.columns(4)
    with c[0]:
        ui.stat("Matches for you", len(recs), f"of {open_n} open opportunities", "auto_awesome")
    with c[1]:
        soon = sum(1 for o in recs if (o["DEADLINE"] - today).days <= 7)
        ui.stat("Closing this week", soon, "eligible matches", "timer")
    with c[2]:
        ui.stat("Saved", len(saved), "on your shortlist", "bookmark")
    with c[3]:
        active = sum(1 for a in apps if a["STATUS"] not in ("Rejected",))
        ui.stat("Applications", active, f"{sum(1 for a in apps if a['STATUS'] == 'Interview')} in interview", "view_kanban")

    st.write("")
    left, right = st.columns([1.8, 1])
    with left:
        ui.section("Recommended for you", "Ranked by your skills, interests, education and goals.", "For you")
        if recs:
            ui.grid(recs[:6], "dash_rec", cols=2)
            st.button("See all matches", on_click=state.go, args=("Explore",),
                      kwargs={"f_sort": "Best match", "f_eligible": True}, icon=":material/arrow_forward:")
        else:
            ui.empty("No matches yet", "Add skills and interests to your profile to get recommendations.", "person_search")
    with right:
        ui.section("Upcoming deadlines", eyebrow="Next 30 days")
        tracked = {a["OPPORTUNITY_ID"] for a in apps} | set(saved)
        pool = [o for o in opps if o["OPPORTUNITY_ID"] in tracked] + recs[:8]
        seen, upcoming = set(), []
        for o in sorted(pool, key=lambda o: o["DEADLINE"]):
            if o["OPPORTUNITY_ID"] not in seen and 0 <= (o["DEADLINE"] - today).days <= 30:
                seen.add(o["OPPORTUNITY_ID"])
                upcoming.append(o)
        with st.container(border=True):
            if upcoming:
                st.markdown(ui.deadline_rows(upcoming[:6]), unsafe_allow_html=True)
            else:
                st.caption("No deadlines in the next 30 days.")

        ui.section("Application progress", eyebrow="Tracker")
        with st.container(border=True):
            counts = Counter(a["STATUS"] for a in apps)
            if not apps:
                st.caption("No applications yet. Click Track on any opportunity.")
            else:
                st.markdown("".join(
                    f'<div style="margin:6px 0"><div class="pb-meta" style="display:flex;justify-content:space-between">'
                    f'<span>{st_}</span><b style="color:#fff">{counts.get(st_, 0)}</b></div>'
                    f'{ui.progress(100 * counts.get(st_, 0) / len(apps))}</div>' for st_ in settings.APPLICATION_STATUSES),
                    unsafe_allow_html=True)
            st.button("Open tracker", on_click=state.go, args=("Applications",), width="stretch")

        ui.section("Saved", eyebrow="Shortlist")
        with st.container(border=True):
            if not saved:
                st.caption("Nothing saved yet.")
            for oid in saved[:5]:
                o = state.opp_by_id(oid)
                if o:
                    st.button(o["TITLE"][:60], key=f"dash_sv_{oid}", on_click=state.go, args=(None, oid),
                              width="stretch", icon=":material/bookmark:")
