"""PathBridge - AI-powered student opportunity platform.

Entry point for both local runs (`streamlit run streamlit_app.py`) and Streamlit in Snowflake.
"""
import streamlit as st

st.set_page_config(page_title="PathBridge | Student Opportunity Platform", page_icon=":material/hub:",
                   layout="wide", initial_sidebar_state="expanded")

from components import ui  # noqa: E402
from config import settings  # noqa: E402
from frontend import state  # noqa: E402
from frontend.views import assistant, dashboard, discover, landing, pages  # noqa: E402

ROUTES = {
    "Home": landing.render,
    "Dashboard": dashboard.render,
    "Discover": discover.render,
    "AI Assistant": assistant.render,
    "Eligibility": pages.eligibility,
    "Saved": pages.saved,
    "Applications": pages.applications,
    "Roadmap": pages.roadmap_view,
    "Profile": pages.profile,
}
ICONS = {
    "Home": ":material/home:", "Dashboard": ":material/space_dashboard:", "Discover": ":material/travel_explore:",
    "AI Assistant": ":material/auto_awesome:", "Eligibility": ":material/verified:", "Saved": ":material/bookmark:",
    "Applications": ":material/view_kanban:", "Roadmap": ":material/route:", "Profile": ":material/person:",
}


def _on_nav():
    st.session_state.detail_id = None


def sidebar():
    with st.sidebar:
        st.markdown('<div class="pb-brand"><div class="pb-logo">P</div>PathBridge</div>', unsafe_allow_html=True)
        st.radio("Navigate", state.PAGES, key="nav", on_change=_on_nav, label_visibility="collapsed",
                 format_func=lambda p: f"{ICONS[p]}  {p}")
        st.divider()
        studs = state.students()
        ids = [s["STUDENT_ID"] for s in studs]
        names = {s["STUDENT_ID"]: s["FULL_NAME"] for s in studs}
        if st.session_state.student_id in ids:
            st.session_state._student_picker = st.session_state.student_id
        st.selectbox("Signed in as", ids, key="_student_picker", format_func=lambda i: names.get(i, i),
                     on_change=state.switch_student)
        store = state.get_store()
        st.caption("Data: Snowflake (PATHBRIDGE_DB)" if store.backend == "snowflake"
                   else "Data: local demo store (no Snowflake session)")
        st.caption(f"{settings.APP_NAME} v1.0 · Demo data")


def main():
    state.init_state()
    ui.inject_css()
    sidebar()
    msg = st.session_state.pop("flash", None)
    if msg:
        st.toast(msg)
    try:
        ROUTES.get(st.session_state.nav, landing.render)()
    except Exception as exc:  # keep the demo alive; never leak internals
        st.error("Something went wrong while loading this page. Please try again.")
        st.caption(type(exc).__name__)


main()
