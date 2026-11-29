from datetime import date

from backend import services
from backend.repository import LocalStore, normalize_opportunity
from database.seed_data import opportunities

OPPS = [normalize_opportunity(o) for o in opportunities()]


def _store(tmp_path):
    return LocalStore(str(tmp_path / "s.json"))


def test_envelopes_and_auth_flow(tmp_path):
    store = _store(tmp_path)
    r = services.register(store, "c1", "Riya Shah", "riya@example.com", "Passw0rd123")
    assert r["ok"] and r["error"] is None and r["data"]["student_id"].startswith("STU-")
    bad = services.login(store, "c1", "riya@example.com", "nope-12345")
    assert bad == {"ok": False, "data": None, "error": "Incorrect email or password."}
    good = services.login(store, "c1", "riya@example.com", "Passw0rd123")
    assert good["ok"] and good["data"]["student_id"] == r["data"]["student_id"]


def test_rate_limit_on_auth(tmp_path, monkeypatch):
    store = _store(tmp_path)
    monkeypatch.setattr(services, "AUTH_LIMITER", services.RateLimiter(3, 60))
    results = [services.login(store, "attacker", "x@example.com", "whatever1") for _ in range(4)]
    assert "Too many attempts" in results[-1]["error"]
    assert services.login(store, "other-client", "x@example.com", "whatever1")["error"] == "Incorrect email or password."


def test_protected_operations_require_auth(tmp_path):
    store = _store(tmp_path)
    for res in (services.get_profile(store, None), services.update_profile(store, None, {"FULL_NAME": "X Y"}),
                services.dashboard(store, OPPS, None), services.set_application_status(store, None, "a", "Applied")):
        assert not res["ok"] and res["error"] == "Please sign in to continue."


def test_profile_validation_and_sanitization(tmp_path):
    store = _store(tmp_path)
    sid = services.register(store, "c", "Dev Kumar", "dev@example.com", "Passw0rd123")["data"]["student_id"]
    assert not services.update_profile(store, sid, {"FULL_NAME": "D", "CGPA": 5})["ok"]
    assert "CGPA" in services.update_profile(store, sid, {"FULL_NAME": "Dev K", "CGPA": 42})["error"]
    assert not services.update_profile(store, sid, {"FULL_NAME": "Dev K", "EDUCATION_LEVEL": "Wizard"})["ok"]
    res = services.update_profile(store, sid, {"FULL_NAME": "<script>alert(1)</script>Dev", "SKILLS": "Python, python, SQL",
                                               "CGPA": 8.5, "GRADUATION_YEAR": 2027, "EDUCATION_YEAR": 3})
    assert res["ok"]
    prof = services.get_profile(store, sid)["data"]
    assert "<" not in prof["FULL_NAME"] and prof["SKILLS"] == "Python,python,SQL" and prof["CGPA"] == 8.5
    assert prof["EMAIL"] == "dev@example.com"  # email cannot be changed through profile update


def test_cross_student_application_access_blocked(tmp_path):
    store = _store(tmp_path)
    a = services.register(store, "c", "Student A", "a@example.com", "Passw0rd123")["data"]["student_id"]
    b = services.register(store, "c", "Student B", "b@example.com", "Passw0rd123")["data"]["student_id"]
    store.add_application(a, "OPP-001")
    app_id = store.applications(a)[0]["APPLICATION_ID"]
    assert services.set_application_status(store, b, app_id, "Selected")["error"] == "Application not found."
    assert not services.set_application_status(store, a, app_id, "Hacked")["ok"]
    assert services.set_application_status(store, a, app_id, "Applied")["ok"]
    assert store.applications(a)[0]["STATUS"] == "Applied"


def test_listing_dashboard_and_scholarships(tmp_path):
    store = _store(tmp_path)
    sid = services.register(store, "c", "Student C", "c@example.com", "Passw0rd123")["data"]["student_id"]
    res = services.list_opportunities(OPPS, "", None, page=1, page_size=500)
    assert res["ok"] and res["data"]["total"] >= 1 and len(res["data"]["items"]) <= 50
    sch = services.list_scholarships(OPPS)
    assert sch["ok"] and all(i["CATEGORY"] == "Scholarships" for i in sch["data"]["items"])
    d = services.dashboard(store, OPPS, sid)
    assert d["ok"] and set(d["data"]["by_status"]) >= {"Interested", "Applied", "Selected"}
    assert all(isinstance(i.get("DEADLINE"), (str, type(None))) for i in res["data"]["items"])  # JSON-serializable
    assert date.today()
