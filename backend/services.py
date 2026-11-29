"""PathBridge service layer: validated, authorized operations with consistent JSON-serializable results.

Every function returns {"ok": bool, "data": ..., "error": str | None}. Callers never receive stack traces;
unexpected errors are logged server-side. Student-scoped operations require the authenticated student id
from the server-side session (never from user input).
"""
from __future__ import annotations

import logging
import re
import time
from collections import defaultdict, deque
from datetime import date

from backend import auth
from config import settings

log = logging.getLogger("pathbridge.api")

EDUCATION = {"High School", "Undergraduate", "Postgraduate", "Graduate"}
_TEXT_LIMITS = {"FULL_NAME": 120, "INSTITUTION": 200, "FIELD_OF_STUDY": 120, "BRANCH": 120, "DEGREE": 80,
                "LOCATION": 120, "CAREER_GOAL": 500, "SKILLS": 2000, "INTERESTS": 2000}
_CTRL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f<>]")


class ValidationError(ValueError):
    pass


def ok(data=None) -> dict:
    return {"ok": True, "data": data, "error": None}


def fail(msg: str) -> dict:
    return {"ok": False, "data": None, "error": msg}


def _guard(fn):
    """Convert expected errors to messages and hide unexpected ones."""
    def wrapper(*a, **kw):
        try:
            return ok(fn(*a, **kw))
        except (ValidationError, auth.AuthError, PermissionError) as ex:
            return fail(str(ex))
        except Exception:
            log.exception("Service call failed: %s", fn.__name__)
            return fail("Something went wrong. Please try again.")
    wrapper.__name__ = fn.__name__
    return wrapper


def clean_text(value, limit: int) -> str:
    return _CTRL.sub(" ", str(value or "")).strip()[:limit]


def clean_csv(value, limit: int = 2000, item: int = 60) -> str:
    items = [clean_text(x, item) for x in str(value or "").split(",")]
    return ",".join(dict.fromkeys(i for i in items if i))[:limit]


def validate_profile(p: dict) -> dict:
    out = {k: clean_text(p.get(k), n) for k, n in _TEXT_LIMITS.items() if k not in ("SKILLS", "INTERESTS")}
    out["SKILLS"], out["INTERESTS"] = clean_csv(p.get("SKILLS")), clean_csv(p.get("INTERESTS"))
    if len(out["FULL_NAME"]) < 2:
        raise ValidationError("Full name is required.")
    edu = p.get("EDUCATION_LEVEL") or "Undergraduate"
    if edu not in EDUCATION:
        raise ValidationError("Invalid education level.")
    out["EDUCATION_LEVEL"] = edu
    try:
        gy = int(p.get("GRADUATION_YEAR") or date.today().year + 2)
        year = int(p.get("EDUCATION_YEAR") or 1)
        cgpa = p.get("CGPA")
        cgpa = None if cgpa in (None, "", 0, 0.0) else round(float(cgpa), 2)
    except (TypeError, ValueError):
        raise ValidationError("Graduation year, year of study and CGPA must be numbers.") from None
    if not 2000 <= gy <= 2040:
        raise ValidationError("Graduation year must be between 2000 and 2040.")
    if not 1 <= year <= 6:
        raise ValidationError("Year of study must be between 1 and 6.")
    if cgpa is not None and not 0 <= cgpa <= 10:
        raise ValidationError("CGPA must be between 0 and 10.")
    out.update(GRADUATION_YEAR=gy, EDUCATION_YEAR=year, CGPA=cgpa)
    return out


# ---------------- Rate limiting (auth endpoints) ----------------
class RateLimiter:
    """Sliding-window limiter keyed by client (IP or session). In-process; per server instance."""

    def __init__(self, limit: int, window_s: int):
        self.limit, self.window = limit, window_s
        self._hits: dict[str, deque] = defaultdict(deque)

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(now)
        return True


AUTH_LIMITER = RateLimiter(settings.AUTH_RATE_LIMIT, settings.AUTH_RATE_WINDOW_SECONDS)


def _require(student_id: str | None) -> str:
    if not student_id:
        raise PermissionError("Please sign in to continue.")
    return student_id


# ---------------- Public API ----------------
@_guard
def register(store, client_key: str, full_name: str, email: str, password: str) -> dict:
    if not AUTH_LIMITER.allow(f"auth:{client_key}"):
        raise auth.AuthError("Too many attempts. Please wait a few minutes and try again.")
    return {"student_id": auth.register(store, clean_text(full_name, 120), email, password)}


@_guard
def login(store, client_key: str, email: str, password: str) -> dict:
    if not AUTH_LIMITER.allow(f"auth:{client_key}"):
        raise auth.AuthError("Too many attempts. Please wait a few minutes and try again.")
    return {"student_id": auth.login(store, email, password)}


@_guard
def get_profile(store, student_id: str | None) -> dict:
    s = store.get_student(_require(student_id))
    if not s:
        raise PermissionError("Profile not found.")
    return {k: (str(v) if isinstance(v, date) else v) for k, v in s.items()}


@_guard
def update_profile(store, student_id: str | None, profile: dict) -> dict:
    sid = _require(student_id)
    current = store.get_student(sid) or {}
    rec = {**validate_profile(profile), "STUDENT_ID": sid, "EMAIL": current.get("EMAIL")}
    rec["FIELD_OF_STUDY"] = rec.get("BRANCH") or rec.get("FIELD_OF_STUDY")
    store.upsert_student(rec)
    return {"student_id": sid}


def _list(opps: list[dict], query: str = "", categories=None, page: int = 1, page_size: int = 12) -> dict:
    from ai_engine.recommender import search

    page_size = max(1, min(int(page_size), 50))
    res = search(opps, clean_text(query, 200), categories or None)
    page = max(1, int(page))
    items = res[(page - 1) * page_size: page * page_size]
    return {"total": len(res), "page": page, "items": [_public(o) for o in items]}


@_guard
def list_opportunities(opps: list[dict], query: str = "", categories=None, page: int = 1, page_size: int = 12) -> dict:
    return _list(opps, query, categories, page, page_size)


@_guard
def list_scholarships(opps: list[dict], page: int = 1) -> dict:
    return _list(opps, categories=["Scholarships"], page=page)


@_guard
def dashboard(store, opps: list[dict], student_id: str | None) -> dict:
    from ai_engine.recommender import recommend

    sid = _require(student_id)
    s = store.get_student(sid) or {}
    apps = store.applications(sid)
    recs = recommend(s, opps, k=6)
    return {"saved": len(store.saved_ids(sid)), "applications": len(apps),
            "by_status": {st: sum(1 for a in apps if a["STATUS"] == st) for st in settings.APPLICATION_STATUSES},
            "recommended": [_public(o) for o in recs]}


@_guard
def set_application_status(store, student_id: str | None, app_id: str, status: str, notes: str = "") -> dict:
    sid = _require(student_id)
    if status not in settings.APPLICATION_STATUSES:
        raise ValidationError("Invalid status.")
    if not any(a["APPLICATION_ID"] == app_id for a in store.applications(sid)):
        raise PermissionError("Application not found.")  # also blocks cross-student access
    store.update_application(app_id, sid, status, clean_text(notes, 2000))
    return {"application_id": app_id, "status": status}


def _public(o: dict) -> dict:
    keys = ("OPPORTUNITY_ID", "TITLE", "ORGANIZATION", "CATEGORY", "LOCATION", "MODE", "DEADLINE", "STIPEND",
            "APPLY_URL", "SOURCE_NAME", "VERIFICATION", "MATCH")
    return {k: (str(o[k]) if isinstance(o.get(k), date) else o.get(k)) for k in keys if k in o}
