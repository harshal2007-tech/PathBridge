"""Session state, caching and actions shared by all views."""
from __future__ import annotations

import streamlit as st

from backend.repository import build_store
from config import settings

PAGES = ["Home", "Dashboard", "Discover", "AI Assistant", "Eligibility", "Saved", "Applications", "Roadmap", "Profile"]


@st.cache_resource(show_spinner=False)
def get_store():
    return build_store()


@st.cache_data(ttl=600, show_spinner=False)
def _load_opportunities(backend: str) -> list[dict]:
    return get_store().list_opportunities()


def opportunities() -> list[dict]:
    return _load_opportunities(get_store().backend)


def opp_by_id(opp_id: str) -> dict | None:
    return next((o for o in opportunities() if o["OPPORTUNITY_ID"] == opp_id), None)


def init_state():
    ss = st.session_state
    ss.setdefault("nav", "Home")
    ss.setdefault("student_id", settings.DEFAULT_STUDENT_ID)
    ss.setdefault("detail_id", None)
    ss.setdefault("chat", [])
    ss.setdefault("ai_calls", 0)
    ss.setdefault("ai_cache", {})
    ss.setdefault("flash", None)


def _memo(key: str, fn):
    """Per-session memo for per-student reads; cleared on writes."""
    cache = st.session_state.setdefault("_memo", {})
    full = f"{key}:{st.session_state.student_id}"
    if full not in cache:
        cache[full] = fn()
    return cache[full]


def invalidate():
    st.session_state["_memo"] = {}


def students() -> list[dict]:
    cache = st.session_state.setdefault("_students", None)
    if cache is None:
        cache = get_store().list_students()
        st.session_state["_students"] = cache
    return cache


def current_student() -> dict:
    sid = st.session_state.student_id
    s = _memo("student", lambda: get_store().get_student(sid))
    if s is None:
        all_s = students()
        s = all_s[0] if all_s else {"STUDENT_ID": sid, "FULL_NAME": "Guest"}
        st.session_state.student_id = s["STUDENT_ID"]
    return s


def saved_ids() -> list[str]:
    return _memo("saved", lambda: get_store().saved_ids(st.session_state.student_id))


def applications() -> list[dict]:
    return _memo("apps", lambda: get_store().applications(st.session_state.student_id))


def flash(msg: str):
    st.session_state.flash = msg


# ---- Actions (used as button callbacks so they run before the next render) ----

def go(page: str, detail_id: str | None = None, **extra):
    st.session_state.nav = page
    st.session_state.detail_id = detail_id
    for k, v in extra.items():
        st.session_state[k] = v


def toggle_save(opp_id: str):
    store = get_store()
    sid = st.session_state.student_id
    if opp_id in saved_ids():
        store.unsave(sid, opp_id)
        flash("Removed from saved opportunities")
    else:
        store.save(sid, opp_id)
        flash("Saved to your list")
    invalidate()


def track(opp_id: str):
    if any(a["OPPORTUNITY_ID"] == opp_id for a in applications()):
        flash("Already in your application tracker")
        return
    get_store().add_application(st.session_state.student_id, opp_id, "Planning", "")
    invalidate()
    flash("Added to your application tracker")


def switch_student():
    st.session_state.student_id = st.session_state._student_picker
    st.session_state.chat = []
    invalidate()
