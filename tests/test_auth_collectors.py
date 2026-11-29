import pytest

from backend import auth
from backend.repository import LocalStore
from collectors.sources import _devpost_end, _unstop_one


def test_password_hash_roundtrip():
    h = auth.hash_password("Passw0rd123", iterations=1000)
    assert h.startswith("pbkdf2_sha256$") and "Passw0rd123" not in h
    assert auth.verify_password("Passw0rd123", h)
    assert not auth.verify_password("wrong", h)


def test_register_login_and_lockout(tmp_path):
    store = LocalStore(str(tmp_path / "s.json"))
    sid = auth.register(store, "Asha Patil", "Asha@Example.com", "Passw0rd123")
    assert auth.login(store, "asha@example.com", "Passw0rd123") == sid
    with pytest.raises(auth.AuthError):
        auth.register(store, "Asha", "asha@example.com", "Passw0rd123")
    for _ in range(5):
        with pytest.raises(auth.AuthError):
            auth.login(store, "asha@example.com", "bad-pass-1")
    with pytest.raises(auth.AuthError, match="Too many"):
        auth.login(store, "asha@example.com", "Passw0rd123")


def test_weak_password_and_bad_email_rejected(tmp_path):
    store = LocalStore(str(tmp_path / "s.json"))
    with pytest.raises(auth.AuthError):
        auth.register(store, "X Y", "x@example.com", "short")
    with pytest.raises(auth.AuthError):
        auth.register(store, "X Y", "not-an-email", "Passw0rd123")


def test_unstop_parser_filters_non_students_and_maps_fields():
    base = {"id": 1, "title": "AI Hackathon", "seo_url": "https://unstop.com/hackathons/x-1", "region": "online",
            "organisation": {"name": "Org"}, "regnRequirements": {"end_regn_dt": "2027-01-05T10:00:00+05:30",
                                                                  "min_team_size": 1, "max_team_size": 4},
            "filters": [{"type": "eligible", "name": "Undergraduate"}], "prizes": [{"cash": 50000, "currency": "fa-rupee"}],
            "required_skills": [{"skill_name": "Python"}], "jobDetail": {"locations": ["Pune"]}}
    r = _unstop_one(base, "Hackathons")
    assert r["DEADLINE"] == "2027-01-05" and r["TEAM_SIZE"] == "1-4 members" and "50,000" in r["STIPEND"]
    assert r["ELIGIBLE_EDUCATION"] == "Undergraduate" and r["APPLY_URL"].startswith("https://unstop.com/")
    assert _unstop_one({**base, "filters": [{"type": "eligible", "name": "Experienced Professionals"}]}, "Jobs") is None
    assert _unstop_one({**base, "seo_url": "https://evil.example.com/x"}, "Jobs") is None


def test_devpost_date_parser():
    assert _devpost_end("Oct 30 - Dec 04, 2026") == "2026-12-04"
    assert _devpost_end("Dec 01 - 05, 2026") == "2026-12-05"
    assert _devpost_end("garbage") is None
