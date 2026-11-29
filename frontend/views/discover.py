from __future__ import annotations

from datetime import date

import streamlit as st

from ai_engine.eligibility import check, missing_skills, split_list
from ai_engine.recommender import all_skills, score, search
from components import ui
from database.seed_data import CATEGORIES
from frontend import state

SORTS = ["Deadline (soonest)", "Best match", "Deadline (latest)"]
MODES = ["Online", "Onsite", "Hybrid"]


def _defaults():
    ss = st.session_state
    ss.setdefault("f_query", "")
    ss.setdefault("f_categories", [])
    ss.setdefault("f_skills", [])
    ss.setdefault("f_modes", [])
    ss.setdefault("f_eligible", False)
    ss.setdefault("f_sort", SORTS[0])


def _clear():
    st.session_state.update(f_query="", f_categories=[], f_skills=[], f_modes=[], f_eligible=False, f_sort=SORTS[0])


def render():
    if st.session_state.get("detail_id"):
        return render_detail(st.session_state.detail_id)
    _defaults()
    opps = state.opportunities()
    student = state.current_student()

    ui.section("Discover opportunities", "Search across all seven categories, filter by what matters, and sort by deadline or fit.",
               "Opportunity search")
    with st.container(border=True):
        st.text_input("Search", key="f_query", placeholder="Try: machine learning, Pune, scholarship, React ...",
                      label_visibility="collapsed")
        c1, c2, c3 = st.columns([2, 2, 1.2])
        c1.multiselect("Category", CATEGORIES, key="f_categories")
        c2.multiselect("Skills", all_skills(opps), key="f_skills")
        c3.multiselect("Mode", MODES, key="f_modes")
        c4, c5, c6 = st.columns([2, 2, 1.2])
        c4.selectbox("Sort by", SORTS, key="f_sort")
        c5.toggle("Only show opportunities I'm eligible for", key="f_eligible")
        c6.button("Clear filters", on_click=_clear, width="stretch", icon=":material/filter_alt_off:")

    ss = st.session_state
    results = search(opps, ss.f_query, ss.f_categories, ss.f_skills, ss.f_modes, student=student,
                     eligible_only=ss.f_eligible, sort=ss.f_sort)
    st.markdown(f"**{len(results)}** opportunities found")
    if not results:
        st.info("No opportunities match these filters. Try removing a filter or a search word.")
    ui.grid(results, "disc", cols=2)
    ui.demo_notice()


def render_detail(opp_id: str):
    o = state.opp_by_id(opp_id)
    st.button("Back to opportunities", on_click=state.go, args=("Discover",), icon=":material/arrow_back:")
    if not o:
        st.error("Opportunity not found.")
        return
    student = state.current_student()
    r = score(student, o)
    elig = check(student, o)
    saved = opp_id in state.saved_ids()
    tracked = any(a["OPPORTUNITY_ID"] == opp_id for a in state.applications())

    color = ui.CATEGORY_STYLE.get(o["CATEGORY"], ("#2F6BFF", ""))[0]
    st.markdown(
        f'<div class="pb-banner" style="background:linear-gradient(120deg,#0A1A3F,{color})">'
        f'{ui.cat_icon(o["CATEGORY"]).replace("pb-ic", "pb-avatar")}<div style="flex:1">'
        f'<p style="text-transform:uppercase;letter-spacing:.1em;font-size:.78rem">{ui.e(o["CATEGORY"])} &middot; Demo data</p>'
        f'<h2>{ui.e(o["TITLE"])}</h2><p>{ui.e(o["ORGANIZATION"])} &middot; {ui.e(o["LOCATION"])} ({ui.e(o["MODE"])})</p></div>'
        f'<div style="text-align:right"><div style="font-size:2.2rem;font-weight:800">{r["score"]}%</div>'
        f'<p>profile match</p></div></div>',
        unsafe_allow_html=True,
    )
    st.write("")
    a1, a2, a3, a4 = st.columns(4)
    a1.button("Saved" if saved else "Save opportunity", on_click=state.toggle_save, args=(opp_id,), width="stretch",
              type="secondary" if saved else "primary",
              icon=":material/bookmark_added:" if saved else ":material/bookmark_add:")
    a2.button("Tracking" if tracked else "Track application", on_click=state.track, args=(opp_id,), width="stretch",
              disabled=tracked, icon=":material/add_task:")
    a3.button("Ask AI about this", on_click=state.go, args=("AI Assistant",),
              kwargs={"ai_pending": f"Am I a good fit for {o['TITLE']} [{opp_id}] and how should I prepare?"},
              width="stretch", icon=":material/auto_awesome:")
    a4.link_button("Apply link (demo)", o.get("APPLY_URL") or "https://example.com", width="stretch",
                   icon=":material/open_in_new:")

    left, right = st.columns([1.6, 1])
    with left:
        with st.container(border=True):
            st.markdown("#### About this opportunity")
            st.write(o.get("DESCRIPTION"))
            f1, f2, f3 = st.columns(3)
            days = (o["DEADLINE"] - date.today()).days if o.get("DEADLINE") else None
            f1.metric("Deadline", f"{o['DEADLINE']:%d %b %Y}" if o.get("DEADLINE") else "Rolling",
                      f"{days} days left" if days is not None and days >= 0 else "Closed", delta_color="off")
            f2.metric("Starts", f"{o['START_DATE']:%d %b %Y}" if o.get("START_DATE") else "TBA")
            f3.markdown(f"<div class='pb-meta'>Reward / Stipend</div><div class='pb-opp-title'>{ui.e(o.get('STIPEND') or '-')}</div>",
                        unsafe_allow_html=True)
            skills = split_list(o.get("REQUIRED_SKILLS"))
            tags = split_list(o.get("TAGS"))
            st.markdown("**Required skills**")
            st.markdown('<div class="pb-chips">' + ("".join(
                ui.chip(s, "green" if s.lower() in {x.lower() for x in split_list(student.get("SKILLS"))} else "")
                for s in skills) or ui.chip("No specific skills required")) + "</div>", unsafe_allow_html=True)
            st.markdown("**Topics**")
            st.markdown('<div class="pb-chips">' + "".join(ui.chip(t, "blue") for t in tags) + "</div>",
                        unsafe_allow_html=True)
        with st.container(border=True):
            st.markdown("#### Why it matches you")
            for reason in r["reasons"] or ["Limited overlap with your current profile - see the skill gaps."]:
                st.markdown(f"- {reason}")
            gaps = missing_skills(student, o)
            if gaps:
                st.markdown("**Skills to build:** " + ", ".join(gaps))
    with right:
        with st.container(border=True):
            st.markdown("#### Eligibility check")
            if elig["eligible"]:
                st.success(f"You are eligible ({elig['score']}% of checks passed)")
            else:
                st.error("You don't meet all requirements yet")
            for c in elig["checks"]:
                icon = ":material/check_circle:" if c["passed"] else (":material/cancel:" if c["hard"] else ":material/info:")
                st.markdown(f"{icon} **{c['label']}**  \n<span class='pb-meta'>{ui.e(c['detail'])}</span>",
                            unsafe_allow_html=True)
        with st.container(border=True):
            st.markdown("#### Eligibility criteria")
            st.markdown(f"- Education: {o.get('ELIGIBLE_EDUCATION') or 'Open'}")
            st.markdown(f"- Minimum CGPA: {o.get('MIN_CGPA') or 'None'}")
            lo, hi = o.get("MIN_GRAD_YEAR"), o.get("MAX_GRAD_YEAR")
            st.markdown(f"- Graduation year: {(str(lo or 'any') + ' - ' + str(hi or 'any')) if (lo or hi) else 'Any'}")
    ui.demo_notice()
