from __future__ import annotations

from datetime import date

import streamlit as st

from ai_engine.eligibility import check, missing_skills, split_list
from ai_engine.recommender import all_skills, score, search
from collectors.sources import LINK_ONLY_SOURCES
from components import ui
from config import settings
from database.seed_data import CATEGORIES
from frontend import state

SORTS = ["Deadline (soonest)", "Best match", "Deadline (latest)"]
MODES = ["Online", "Onsite", "Hybrid"]

PAGES = {  # page -> (categories, eyebrow, title, subtitle)
    "Explore": (None, "Explore", "Explore opportunities",
                "Search every listing across all categories. Filter by what matters and sort by deadline or fit."),
    "Hackathons": (["Hackathons", "Competitions"], "Hackathons", "Hackathons & competitions",
                   "Registration deadlines, themes, team sizes, prize pools and organizers - online and in person."),
    "Internships": (["Internships"], "Internships", "Internships",
                    "Paid and unpaid internships with stipend, skills, eligibility and location."),
    "Jobs": (["Jobs"], "Jobs", "Jobs for students & freshers",
             "Entry-level roles open to students and fresh graduates."),
    "Scholarships": (["Scholarships"], "Scholarships", "Scholarships",
                     "Scholarship amount, eligibility, academic requirements and deadlines."),
    "Events & Courses": (["Events", "Courses and Certifications"], "Learn", "Events, workshops & courses",
                         "Workshops, conferences, webinars, certifications and learning programs."),
    "Mentorship": (["Mentorship Programs"], "Mentorship", "Mentorship programs",
                   "Programs that pair you with experienced mentors."),
}


def _k(page: str, name: str) -> str:
    return f"f_{name}" if page == "Explore" else f"{page[:4].lower()}_{name}"


def _defaults(page: str):
    ss = st.session_state
    for name, val in (("query", ""), ("categories", []), ("skills", []), ("modes", []), ("eligible", False),
                      ("sort", SORTS[0])):
        ss.setdefault(_k(page, name), val)


def _clear(page: str):
    st.session_state.update({_k(page, "query"): "", _k(page, "categories"): [], _k(page, "skills"): [],
                             _k(page, "modes"): [], _k(page, "eligible"): False, _k(page, "sort"): SORTS[0],
                             f"{page}_page": 1})


def _reset_page(page: str):
    st.session_state[f"{page}_page"] = 1


def render(page: str = "Explore"):
    cats, eyebrow, title, sub = PAGES[page]
    _defaults(page)
    all_opps = state.opportunities()
    opps = [o for o in all_opps if not cats or o["CATEGORY"] in cats]
    student = state.current_student() if state.signed_in() else None
    ui.section(title, sub, eyebrow)

    with st.container(border=True):
        st.text_input("Search", key=_k(page, "query"), placeholder="Search by title, organization, skill, city ...",
                      label_visibility="collapsed", on_change=_reset_page, args=(page,))
        c1, c2, c3 = st.columns([2, 2, 1.3])
        if not cats or len(cats) > 1:
            c1.multiselect("Category", cats or CATEGORIES, key=_k(page, "categories"), on_change=_reset_page, args=(page,))
        c2.multiselect("Skills", all_skills(opps), key=_k(page, "skills"), on_change=_reset_page, args=(page,))
        c3.multiselect("Mode", MODES, key=_k(page, "modes"), on_change=_reset_page, args=(page,))
        c4, c5, c6 = st.columns([2, 2, 1.3], vertical_alignment="center")
        c4.selectbox("Sort by", SORTS if student else [s for s in SORTS if s != "Best match"], key=_k(page, "sort"))
        if student:
            c5.toggle("Only opportunities I'm eligible for", key=_k(page, "eligible"), on_change=_reset_page, args=(page,))
        c6.button("Clear filters", key=f"{page}_clear", on_click=_clear, args=(page,), width="stretch",
                  icon=":material/filter_alt_off:")

    ss = st.session_state
    sel_cats = ss.get(_k(page, "categories")) or cats
    sort = ss[_k(page, "sort")] if (student or ss[_k(page, "sort")] != "Best match") else SORTS[0]
    with st.spinner("Finding opportunities..."):
        results = search(opps, ss[_k(page, "query")], sel_cats, ss[_k(page, "skills")], ss[_k(page, "modes")],
                         student=student, eligible_only=bool(student and ss.get(_k(page, "eligible"))), sort=sort)
    items, pages = ui.paginate(results, page, settings.PAGE_SIZE)
    st.markdown(f"<div class='pb-meta' style='margin:6px 0 10px'><b style='color:#fff'>{len(results)}</b> "
                f"opportunities found</div>", unsafe_allow_html=True)
    if not results:
        ui.empty("No opportunities match", "Try removing a filter or searching for something broader.")
    ui.grid(items, page.lower().replace(" ", "_").replace("&", ""), cols=2, show_desc=True)
    ui.pager(page, pages, len(results))

    if page == "Scholarships":
        st.write("")
        ui.section("Official scholarship portals", "Government and trusted portals - apply directly on the official site.",
                   "Official sources")
        cols = st.columns(3)
        for i, s in enumerate([s for s in LINK_ONLY_SOURCES if s["kind"] == "Scholarships"]):
            with cols[i % 3]:
                with st.container(border=True):
                    st.markdown(f"**{s['name']}**")
                    st.caption("Official portal · linked, not copied")
                    st.link_button("Visit official site", s["url"], width="stretch", icon=":material/open_in_new:")
    if page == "Hackathons":
        st.write("")
        ui.section("More hackathon directories", eyebrow="Official sources")
        cols = st.columns(3)
        for i, s in enumerate([s for s in LINK_ONLY_SOURCES if s["kind"] == "Hackathons"]):
            with cols[i % 3]:
                with st.container(border=True):
                    st.markdown(f"**{s['name']}**")
                    st.caption("External directory · linked, not copied")
                    st.link_button("Open directory", s["url"], width="stretch", icon=":material/open_in_new:")
    st.write("")
    ui.demo_notice()


def render_detail(opp_id: str):
    o = state.opp_by_id(opp_id)
    st.button("Back", on_click=lambda: st.session_state.update(detail_id=None), icon=":material/arrow_back:")
    if not o:
        ui.empty("Opportunity not found", "It may have been removed by its source.")
        return
    signed = state.signed_in()
    student = state.current_student() if signed else {}
    r = score(student, o) if signed else None
    elig = check(student, o) if signed else None
    saved = opp_id in state.saved_ids()
    tracked = any(a["OPPORTUNITY_ID"] == opp_id for a in state.applications())
    match = (f'<div style="text-align:right"><div style="font-size:2.2rem;font-weight:800;color:#B6FF4A">{r["score"]}%</div>'
             f'<p>profile match</p></div>') if r else ""
    st.markdown(
        f'<div class="pb-banner">{ui.cat_icon(o["CATEGORY"])}<div style="flex:1;min-width:0">'
        f'<div class="pb-chips" style="margin:0 0 8px">{ui.chip(o["CATEGORY"])}{ui.verification_badge(o)}'
        f'{ui.deadline_chip(o.get("DEADLINE"))}</div>'
        f'<h2>{ui.e(o["TITLE"])}</h2><p>{ui.e(o["ORGANIZATION"])} &middot; {ui.e(o["LOCATION"])} ({ui.e(o["MODE"])})</p>'
        f'</div>{match}</div>', unsafe_allow_html=True)
    st.write("")
    a1, a2, a3, a4 = st.columns(4)
    url = ui.safe_url(o.get("APPLY_URL"))
    if url and not o.get("IS_DEMO_DATA"):
        a1.link_button("Apply on official site", url, type="primary", width="stretch", icon=":material/open_in_new:")
    else:
        a1.button("Demo listing - no application", disabled=True, width="stretch")
    a2.button("Saved" if saved else "Save", on_click=state.toggle_save, args=(opp_id,), width="stretch",
              icon=":material/bookmark_added:" if saved else ":material/bookmark_add:")
    a3.button("Tracking" if tracked else "Track application", on_click=state.track, args=(opp_id,), width="stretch",
              disabled=tracked, icon=":material/add_task:")
    a4.button("Ask the assistant", on_click=state.go, args=("Career Assistant",),
              kwargs={"ai_pending": f"Am I a good fit for {o['TITLE']} and how should I prepare?", "detail_id": None},
              width="stretch", icon=":material/forum:")

    left, right = st.columns([1.6, 1])
    with left:
        with st.container(border=True):
            st.markdown("#### Overview")
            st.write(o.get("DESCRIPTION") or "See the official listing for full details.")
            f1, f2, f3 = st.columns(3)
            days = (o["DEADLINE"] - date.today()).days if o.get("DEADLINE") else None
            f1.metric("Deadline", f"{o['DEADLINE']:%d %b %Y}" if o.get("DEADLINE") else "Rolling",
                      f"{days} days left" if days is not None and days >= 0 else "Closed", delta_color="off")
            f2.metric("Opens", f"{o['START_DATE']:%d %b %Y}" if o.get("START_DATE") else "Open now")
            f3.markdown(f"<div class='pb-meta'>Prize / Stipend</div><div class='pb-card-title'>{ui.e(o.get('STIPEND') or 'See listing')}</div>",
                        unsafe_allow_html=True)
            facts = [("Team size", o.get("TEAM_SIZE")), ("Themes", (o.get("THEMES") or "").replace(",", ", ")),
                     ("Required documents", o.get("DOCUMENTS") or "As listed on the official page")]
            st.markdown("".join(f"<div class='pb-meta' style='margin-top:8px'>{ui.e(k)}: <b style='color:#fff'>{ui.e(v)}</b></div>"
                                for k, v in facts if v), unsafe_allow_html=True)
            skills = split_list(o.get("REQUIRED_SKILLS"))
            have = {x.lower() for x in split_list(student.get("SKILLS"))}
            st.markdown("**Skills**")
            st.markdown('<div class="pb-chips">' + ("".join(ui.chip(s, "neon" if s.lower() in have else "") for s in skills)
                        or ui.chip("No specific skills listed")) + "</div>", unsafe_allow_html=True)
        if r:
            with st.container(border=True):
                st.markdown("#### Why it matches you")
                for reason in r["reasons"] or ["Limited overlap with your profile - see skills to build."]:
                    st.markdown(f"- {reason}")
                gaps = missing_skills(student, o)
                if gaps:
                    st.markdown("**Skills to build:** " + ", ".join(gaps))
        with st.container(border=True):
            st.markdown("#### Source")
            src = ui.safe_url(o.get("SOURCE_URL"))
            st.markdown(f"<div class='pb-meta'>Listed by <b style='color:#fff'>{ui.e(o.get('SOURCE_NAME'))}</b>"
                        + (f" &middot; collected {o['COLLECTED_AT']:%d %b %Y}" if o.get("COLLECTED_AT") else "")
                        + (f" &middot; last checked {o['LAST_CHECKED_AT']:%d %b %Y}" if o.get("LAST_CHECKED_AT") else "")
                        + "</div>", unsafe_allow_html=True)
            if src and not o.get("IS_DEMO_DATA"):
                st.link_button("View original listing", src, icon=":material/link:")
            st.caption("PathBridge shows a summary. Always confirm eligibility and dates on the official page.")
    with right:
        with st.container(border=True):
            st.markdown("#### Eligibility")
            st.markdown(f"<div class='pb-meta'>{ui.e(o.get('ELIGIBILITY_TEXT') or 'Education: ' + (o.get('ELIGIBLE_EDUCATION') or 'Open'))}</div>",
                        unsafe_allow_html=True)
            if elig:
                st.write("")
                (st.success if elig["eligible"] else st.warning)(
                    "You meet the listed requirements" if elig["eligible"] else "Some requirements are not met yet")
                for c in elig["checks"]:
                    ic = ":material/check_circle:" if c["passed"] else (":material/cancel:" if c["hard"] else ":material/info:")
                    st.markdown(f"{ic} **{c['label']}**  \n<span class='pb-meta'>{ui.e(c['detail'])}</span>",
                                unsafe_allow_html=True)
            else:
                st.button("Sign in to check your eligibility", on_click=state.require_login, args=("Explore",),
                          width="stretch", type="primary")
        with st.container(border=True):
            st.markdown("#### Requirements")
            st.markdown(f"- Education: {(o.get('ELIGIBLE_EDUCATION') or 'Open').replace(',', ', ')}")
            st.markdown(f"- Minimum CGPA: {o.get('MIN_CGPA') or 'Not specified'}")
            lo, hi = o.get("MIN_GRAD_YEAR"), o.get("MAX_GRAD_YEAR")
            st.markdown(f"- Graduation year: {(str(lo or 'any') + ' - ' + str(hi or 'any')) if (lo or hi) else 'Any'}")
