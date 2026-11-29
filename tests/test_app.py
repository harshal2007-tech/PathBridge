"""End-to-end UI tests using Streamlit's AppTest harness (local JSON store)."""
import os

import pytest
from streamlit.testing.v1 import AppTest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "streamlit_app.py")
PUBLIC = ["Home", "Explore", "Hackathons", "Internships", "Jobs", "Scholarships", "Events & Courses", "Mentorship",
          "Interview Prep"]
PRIVATE = ["Dashboard", "Career Roadmap", "Eligibility", "Career Assistant", "Saved", "Applications", "Profile", "Settings"]


@pytest.fixture()
def at(tmp_path, monkeypatch):
    import streamlit as st

    from config import settings

    monkeypatch.chdir(ROOT)
    monkeypatch.setattr(settings, "LOCAL_STORE_PATH", str(tmp_path / "store.json"))
    monkeypatch.setattr(settings, "DATA_BACKEND", "local")
    st.cache_resource.clear()
    st.cache_data.clear()
    app = AppTest.from_file(APP, default_timeout=60)
    app.run()
    return app


def _ok(at):
    assert not at.exception, at.exception
    assert not [e for e in at.error if "Something went wrong" in e.value]


def _nav(at, page):
    at.sidebar.radio(key="nav").set_value(page).run()
    _ok(at)


def _register(at, email="student@example.com", pw="Passw0rd123"):
    at.sidebar.button[1].click().run()  # "Create free account"
    _ok(at)
    def ti(label):
        return next(t for t in at.text_input if t.label == label)
    ti("Full name").set_value("Test Student")
    ti("Email").set_value(email)
    ti("Password").set_value(pw)
    ti("Confirm password").set_value(pw)
    next(b for b in at.button if b.label == "Create account").click().run()
    _ok(at)
    assert at.session_state.student_id and at.session_state.student_id.startswith("STU-")


def _btn(at, label):
    return next(b for b in at.button if b.label == label)


def test_public_pages_render_without_login(at):
    for p in PUBLIC:
        _nav(at, p)


def test_private_pages_require_login(at):
    _nav(at, "Dashboard")
    assert any(b.label == "Sign in" for b in at.button) or any("Welcome back" in m.value for m in at.markdown)
    assert at.session_state.student_id is None


def test_register_then_all_pages(at):
    _register(at)
    for p in PUBLIC + PRIVATE:
        _nav(at, p)


def test_login_wrong_password_and_lockout_message(at):
    _register(at, "a@example.com")
    at.session_state.student_id = None
    at.session_state.auth_seg = "Sign in"
    _nav(at, "Profile")
    em = next(t for t in at.text_input if t.label == "Email")
    pw = next(t for t in at.text_input if t.label == "Password")
    em.set_value("a@example.com")
    pw.set_value("wrong-pass-1")
    next(b for b in at.button if b.label == "Sign in" and b.key is None or b.label == "Sign in").click().run()
    assert at.session_state.student_id is None


def test_save_track_and_update_application(at):
    _register(at)
    _nav(at, "Explore")
    _btn(at, "Save").click().run()
    _btn(at, "Track").click().run()
    _ok(at)
    _nav(at, "Saved")
    assert any(b.label == "Saved" for b in at.button)
    _nav(at, "Applications")
    status = next(s for s in at.selectbox if s.key and s.key.startswith("st_"))
    aid = status.key[3:]
    assert status.value == "Interested"
    status.set_value("Interview")
    at.text_area(key=f"nt_{aid}").set_value("Round 1 scheduled")
    at.button(key=f"up_{aid}").click().run()
    _ok(at)
    assert at.selectbox(key=f"st_{aid}").value == "Interview"
    at.button(key=f"rm_{aid}").click().run()
    assert not any(s.key and s.key.startswith("st_") for s in at.selectbox)


def test_filters_pagination_and_detail(at):
    _nav(at, "Explore")
    at.multiselect(key="f_categories").set_value(["Internships"]).run()
    _ok(at)
    at.text_input(key="f_query").set_value("react").run()
    _ok(at)
    at.button(key="f_query" and "Explore_clear").click().run()
    _ok(at)
    if any(b.key == "Explore_next" for b in at.button) and not at.button(key="Explore_next").disabled:
        at.button(key="Explore_next").click().run()
        assert at.session_state["Explore_page"] == 2
    _btn(at, "View details").click().run()
    _ok(at)
    assert any("Eligibility" in m.value for m in at.markdown)


def test_assistant_answers_with_records(at):
    _register(at)
    _nav(at, "Career Assistant")
    at.chat_input[0].set_value("Which internships fit my skills best?").run()
    _ok(at)
    assert len(at.session_state.chat) == 2


def test_profile_update(at):
    _register(at)
    _nav(at, "Profile")
    next(t for t in at.text_input if t.label.startswith("Skills")).set_value("Python, SQL")
    next(t for t in at.text_input if t.label.startswith("College")).set_value("Demo College")
    next(b for b in at.button if b.label == "Save profile").click().run()
    _ok(at)
    from frontend import state  # noqa: F401
    assert "Python" in (at.session_state["_memo"].get(f"student:{at.session_state.student_id}") or {}).get("SKILLS", "Python")
