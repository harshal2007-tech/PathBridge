"""Session state, caching, auth and actions shared by all views."""
from __future__ import annotations

import streamlit as st

from backend import auth
from backend.repository import build_store

# (page, icon, requires_login)
NAV = [
    ("Home", ":material/home:", False),
    ("Dashboard", ":material/space_dashboard:", True),
    ("Explore", ":material/travel_explore:", False),
    ("Hackathons", ":material/code:", False),
    ("Internships", ":material/work_history:", False),
    ("Jobs", ":material/business_center:", False),
    ("Scholarships", ":material/school:", False),
    ("Events & Courses", ":material/event:", False),
    ("Mentorship", ":material/diversity_3:", False),
    ("Interview Prep", ":material/record_voice_over:", False),
    ("Career Roadmap", ":material/route:", True),
    ("Eligibility", ":material/verified:", True),
    ("Career Assistant", ":material/forum:", True),
    ("Saved", ":material/bookmark:", True),
    ("Applications", ":material/view_kanban:", True),
    ("Profile", ":material/person:", True),
    ("Settings", ":material/settings:", True),
]
PAGES = [p for p, _, _ in NAV]
ICONS = {p: i for p, i, _ in NAV}
PROTECTED = {p for p, _, r in NAV if r}


@st.cache_resource(show_spinner=False)
def get_store():
    return build_store()


@st.cache_data(ttl=600, show_spinner=False)
def _load_opportunities(backend: str) -> list[dict]:
    return get_store().list_opportunities()


def all_opportunities() -> list[dict]:
    return _load_opportunities(get_store().backend)


def has_real_data() -> bool:
    return any(not o.get("IS_DEMO_DATA") for o in all_opportunities())


def opportunities() -> list[dict]:
    """Listings visible to students: real records, plus demo records only when enabled in Settings."""
    show_demo = st.session_state.get("show_demo", not has_real_data())
    return [o for o in all_opportunities() if show_demo or not o.get("IS_DEMO_DATA")]


def opp_by_id(opp_id: str) -> dict | None:
    return next((o for o in all_opportunities() if o["OPPORTUNITY_ID"] == opp_id), None)


def init_state():
    ss = st.session_state
    ss.setdefault("nav", "Home")
    ss.setdefault("student_id", None)
    ss.setdefault("detail_id", None)
    ss.setdefault("chat", [])
    ss.setdefault("ai_calls", 0)
    ss.setdefault("ai_cache", {})
    ss.setdefault("flash", None)
    ss.setdefault("auth_mode", "signin")
    if ss.student_id is None and not ss.get("_sso_checked"):
        ss._sso_checked = True
        user = auth.snowflake_identity()
        if user:  # Streamlit in Snowflake: viewer already authenticated by Snowflake
            try:
                ss.student_id = auth.sso_login(get_store(), user)
            except Exception:
                ss.student_id = None


def signed_in() -> bool:
    return bool(st.session_state.get("student_id"))


def _memo(key: str, fn):
    cache = st.session_state.setdefault("_memo", {})
    full = f"{key}:{st.session_state.student_id}"
    if full not in cache:
        cache[full] = fn()
    return cache[full]


def invalidate():
    st.session_state["_memo"] = {}


def current_student() -> dict:
    sid = st.session_state.student_id
    if not sid:
        return {}
    return _memo("student", lambda: get_store().get_student(sid)) or {"STUDENT_ID": sid, "FULL_NAME": "Student"}


def saved_ids() -> list[str]:
    if not signed_in():
        return []
    return _memo("saved", lambda: get_store().saved_ids(st.session_state.student_id))


def applications() -> list[dict]:
    if not signed_in():
        return []
    return _memo("apps", lambda: get_store().applications(st.session_state.student_id))


def flash(msg: str):
    st.session_state.flash = msg


# ---- Actions (button callbacks run before the next render) ----

def go(page: str | None, detail_id: str | None = None, **extra):
    if page:
        st.session_state.nav = page
    st.session_state.detail_id = detail_id
    for k, v in extra.items():
        st.session_state[k] = v


def require_login(next_page: str = "Dashboard"):
    st.session_state.after_login = next_page
    st.session_state.nav = "Profile"
    flash("Sign in or create a free account to continue")


def toggle_save(opp_id: str):
    if not signed_in():
        return require_login(st.session_state.nav)
    store = get_store()
    sid = st.session_state.student_id
    if opp_id in saved_ids():
        store.unsave(sid, opp_id)
        flash("Removed from saved")
    else:
        store.save(sid, opp_id)
        flash("Saved to your list")
    invalidate()


def track(opp_id: str):
    if not signed_in():
        return require_login(st.session_state.nav)
    if any(a["OPPORTUNITY_ID"] == opp_id for a in applications()):
        flash("Already in your application tracker")
        return
    get_store().add_application(st.session_state.student_id, opp_id, "Interested", "")
    invalidate()
    flash("Added to your application tracker")


def sign_out():
    keep = {"nav": "Home", "_sso_checked": True}
    for k in list(st.session_state.keys()):
        del st.session_state[k]
    st.session_state.update(keep)
    flash("Signed out")
