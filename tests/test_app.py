"""End-to-end UI tests using Streamlit's AppTest harness (local JSON store)."""
import os

import pytest
from streamlit.testing.v1 import AppTest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "streamlit_app.py")
PAGES = ["Home", "Dashboard", "Discover", "AI Assistant", "Eligibility", "Saved", "Applications", "Roadmap", "Profile"]


@pytest.fixture()
def at(tmp_path, monkeypatch):
    import streamlit as st

    from config import settings

    monkeypatch.chdir(ROOT)
    monkeypatch.setattr(settings, "LOCAL_STORE_PATH", str(tmp_path / "store.json"))
    st.cache_resource.clear()
    st.cache_data.clear()
    app = AppTest.from_file(APP, default_timeout=30)
    app.run()
    return app


def _nav(at, page):
    at.sidebar.radio(key="nav").set_value(page).run()
    assert not at.exception, at.exception
    assert not [e for e in at.error if "Something went wrong" in e.value], page


def _btn(at, label):
    return next(b for b in at.button if b.label == label)


def test_all_pages_render(at):
    for p in PAGES:
        _nav(at, p)


def test_save_track_and_update_application(at):
    _nav(at, "Discover")
    _btn(at, "Save").click().run()
    _btn(at, "Track").click().run()
    assert not at.exception
    _nav(at, "Saved")
    assert any(b.label == "Saved" for b in at.button)
    _nav(at, "Applications")
    status = next(s for s in at.selectbox if s.key and s.key.startswith("st_"))
    aid = status.key[3:]
    status.set_value("Applied")
    at.text_area(key=f"nt_{aid}").set_value("Submitted resume")
    at.button(key=f"up_{aid}").click().run()
    assert not at.exception
    assert at.selectbox(key=f"st_{aid}").value == "Applied"
    at.button(key=f"rm_{aid}").click().run()
    assert not any(s.key and s.key.startswith("st_") for s in at.selectbox)


def test_discover_filters_and_detail(at):
    _nav(at, "Discover")
    at.multiselect(key="f_categories").set_value(["Internships"]).run()
    assert any("5" in m.value and "opportunities found" in m.value for m in at.markdown)
    at.text_input(key="f_query").set_value("react").run()
    assert any("1** opportunities found" in m.value for m in at.markdown)
    _btn(at, "Details").click().run()
    assert any("Eligibility check" in m.value for m in at.markdown)
    _btn(at, "Back to opportunities").click().run()
    assert not at.exception


def test_assistant_answers_with_records(at):
    _nav(at, "AI Assistant")
    at.chat_input[0].set_value("Which internships fit my skills best?").run()
    assert not at.exception
    assert len(at.session_state.chat) == 2
    assert "OPP-" in at.session_state.chat[1]["content"]


def test_profile_create(at):
    _nav(at, "Profile")
    at.radio(key="profile_mode").set_value("Create new profile").run()
    next(t for t in at.text_input if t.label.startswith("Full name")).set_value("Test Student")
    form_inputs = [t for t in at.text_input if t.label.startswith("Skills")]
    form_inputs[0].set_value("Python, SQL")
    next(b for b in at.button if b.label == "Create profile").click().run()
    assert not at.exception
    assert at.session_state.student_id.startswith("STU-")
    assert at.session_state.student_id != "STU-DEMO-001"
