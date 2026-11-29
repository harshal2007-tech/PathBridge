"""PathBridge - the bridge between students and opportunities.

Entry point for local runs (`streamlit run streamlit_app.py`) and Streamlit in Snowflake.
"""
import logging

import streamlit as st

st.set_page_config(page_title="PathBridge | Discover Opportunities. Unlock Your Potential.",
                   page_icon=":material/conversion_path:", layout="wide", initial_sidebar_state="expanded")

from components import ui  # noqa: E402
from config import settings  # noqa: E402
from frontend import state  # noqa: E402
from frontend.views import assistant, dashboard, discover, interview, landing, pages  # noqa: E402

ROUTES = {
    "Home": landing.render,
    "Dashboard": dashboard.render,
    "Explore": lambda: discover.render("Explore"),
    "Hackathons": lambda: discover.render("Hackathons"),
    "Internships": lambda: discover.render("Internships"),
    "Jobs": lambda: discover.render("Jobs"),
    "Scholarships": lambda: discover.render("Scholarships"),
    "Events & Courses": lambda: discover.render("Events & Courses"),
    "Mentorship": lambda: discover.render("Mentorship"),
    "Interview Prep": interview.render,
    "Career Roadmap": pages.roadmap_view,
    "Eligibility": pages.eligibility,
    "Career Assistant": assistant.render,
    "Saved": pages.saved,
    "Applications": pages.applications,
    "Profile": pages.profile,
    "Settings": pages.settings_page,
}


def _on_nav():
    st.session_state.detail_id = None


@st.fragment(run_every=settings.LIVE_REFRESH_SECONDS)
def live_sync():
    """Real-time sync for real-time backends: re-render when this student's data changes elsewhere."""
    store = state.get_store()
    try:
        sig = store.live_signature(st.session_state.student_id)
    except Exception:
        return
    last = st.session_state.get("_live_sig")
    st.session_state["_live_sig"] = sig
    if last is not None and last != sig:
        state.invalidate()
        st.rerun(scope="app")


def sidebar():
    with st.sidebar:
        st.markdown(f'<div class="pb-brand"><div class="pb-logo">{ui.icon("conversion_path")}</div>PathBridge</div>',
                    unsafe_allow_html=True)
        if st.session_state.nav not in state.PAGES:
            st.session_state.nav = "Home"
        st.radio("Navigate", state.PAGES, key="nav", on_change=_on_nav, label_visibility="collapsed",
                 format_func=lambda p: f"{state.ICONS[p]}  {p}")
        st.divider()
        if state.signed_in():
            s = state.current_student()
            name = str(s.get("FULL_NAME") or "Student")
            st.markdown(f'<div class="pb-user"><div class="av">{ui.e(name[:1].upper())}</div><div><b>{ui.e(name[:28])}</b>'
                        f'<span>{ui.e((s.get("INSTITUTION") or "Student")[:30])}</span></div></div>', unsafe_allow_html=True)
            st.write("")
            st.button("Sign out", on_click=state.sign_out, width="stretch", icon=":material/logout:")
            if getattr(state.get_store(), "realtime", False):
                live_sync()
        else:
            st.button("Sign in", on_click=state.go, args=("Profile",), kwargs={"auth_mode": "signin"}, width="stretch",
                      type="primary")
            st.button("Create free account", on_click=state.go, args=("Profile",), kwargs={"auth_mode": "register"},
                      width="stretch")
        st.caption(settings.TAGLINE)


def main():
    state.init_state()
    state.enforce_session_expiry()
    if "_next_nav" in st.session_state:  # deferred navigation (set after widgets rendered)
        st.session_state.nav = st.session_state.pop("_next_nav")
        st.session_state.detail_id = None
    ui.inject_css()
    sidebar()
    msg = st.session_state.pop("flash", None)
    if msg:
        st.toast(msg)
    page = st.session_state.nav
    try:
        if st.session_state.get("detail_id"):
            discover.render_detail(st.session_state.detail_id)
        elif page in state.PROTECTED and not state.signed_in():
            st.session_state.after_login = page
            pages.auth_page()
        else:
            ROUTES.get(page, landing.render)()
    except Exception:  # keep the product usable; never leak internals to students
        logging.getLogger("pathbridge").exception("Page render failed: %s", page)
        st.error("Something went wrong while loading this page. Please try again.")


main()
