from backend.convex_store import ConvexHTTP, ConvexStore, _opp_from_convex, _opp_to_convex, _student_from_convex, \
    _student_to_convex
from backend.repository import normalize_opportunity
from database.seed_data import DEMO_STUDENTS, opportunities


def test_opportunity_round_trip():
    for raw in opportunities():
        o = normalize_opportunity(raw)
        back = _opp_from_convex({**_opp_to_convex(o)})
        for k in ("OPPORTUNITY_ID", "TITLE", "CATEGORY", "DEADLINE", "MIN_CGPA", "MIN_GRAD_YEAR", "REQUIRED_SKILLS"):
            assert back[k] == o[k], k


def test_student_round_trip():
    s = DEMO_STUDENTS[0]
    c = _student_to_convex(s)
    c = {**c, "externalId": c.pop("studentId")}
    back = _student_from_convex(c)
    assert back["SKILLS"] == s["SKILLS"] and back["INTERESTS"] == s["INTERESTS"] and back["CGPA"] == s["CGPA"]


class FakeHTTP(ConvexHTTP):
    def __init__(self):
        self.calls = []

    def _call(self, kind, path, args):
        self.calls.append((kind, path, args))
        return {"saved:listForStudent": [{"opportunityId": "OPP-001", "savedAt": 1}]}.get(path)


def test_store_routes_calls_with_student_scope():
    fake = FakeHTTP()
    store = ConvexStore(fake)
    assert store.saved_ids("STU-DEMO-001") == ["OPP-001"]
    store.save("STU-DEMO-001", "OPP-002")
    store.update_application("app1", "STU-DEMO-001", "Applied", "n")
    assert ("mutation", "saved:save", {"studentId": "STU-DEMO-001", "opportunityId": "OPP-002"}) in fake.calls
    assert fake.calls[-1][2]["studentId"] == "STU-DEMO-001"
    assert not store.has_cortex


def test_rejects_insecure_url():
    import pytest

    with pytest.raises(Exception):
        ConvexHTTP("http://evil.example.com", "k" * 40)
