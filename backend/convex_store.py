"""Convex application backend adapter (server-side only).

Calls Convex public functions through the official HTTP functions API (`/api/query`, `/api/mutation`)
using only the Python standard library. Every call carries the server secret, which never reaches the
browser: Streamlit renders on the server, and the secret is read from the process environment or the
git-ignored `.env.local` file.

Snowflake stays responsible for AI: when a Snowpark session is available, `cortex_complete` delegates
to Snowflake Cortex.
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from datetime import date

from backend.repository import STUDENT_FIELDS, normalize_opportunity
from config import settings
from database.seed_data import DEMO_STUDENTS, opportunities as seed_opportunities


class ConvexError(RuntimeError):
    pass


def load_env_local(path: str | None = None) -> None:
    """Load KEY=VALUE pairs from .env.local into os.environ (without overriding existing values)."""
    path = path or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env.local")
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, val = line.split("=", 1)
            os.environ.setdefault(k.strip(), val.split(" #", 1)[0].strip().strip('"').strip("'"))


def _split(v) -> list[str]:
    return [x.strip() for x in str(v or "").split(",") if x.strip()]


class ConvexHTTP:
    def __init__(self, url: str, server_key: str, timeout: float = 10.0):
        if not url.startswith("https://") and not url.startswith("http://127.0.0.1"):
            raise ConvexError("CONVEX_URL must use https")
        self.url = url.rstrip("/")
        self._key = server_key
        self.timeout = timeout

    def _call(self, kind: str, path: str, args: dict):
        body = json.dumps({"path": path, "args": {"serverKey": self._key, **args}, "format": "json"}).encode()
        req = urllib.request.Request(f"{self.url}/api/{kind}", data=body, method="POST",
                                     headers={"Content-Type": "application/json", "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                payload = json.loads(resp.read().decode())
        except urllib.error.HTTPError as e:
            try:
                payload = json.loads(e.read().decode())
            except Exception:
                raise ConvexError(f"Convex HTTP {e.code}") from None
        except urllib.error.URLError as e:
            raise ConvexError(f"Convex unreachable: {e.reason}") from None
        if payload.get("status") != "success":
            msg = payload.get("errorData") or payload.get("errorMessage") or "Convex function failed"
            raise ConvexError(str(msg)[:300])
        return payload.get("value")

    def query(self, path: str, **args):
        return self._call("query", path, args)

    def mutation(self, path: str, **args):
        return self._call("mutation", path, args)


def _opp_to_convex(o: dict) -> dict:
    def d(x):
        return x.isoformat() if isinstance(x, date) else (str(x)[:10] if x else None)

    rec = {
        "externalId": o["OPPORTUNITY_ID"], "title": o["TITLE"], "organization": o["ORGANIZATION"],
        "category": o["CATEGORY"], "description": o.get("DESCRIPTION") or "", "location": o.get("LOCATION") or "",
        "mode": o.get("MODE") or "", "deadline": d(o["DEADLINE"]), "stipend": o.get("STIPEND") or "",
        "requiredSkills": _split(o.get("REQUIRED_SKILLS")), "tags": _split(o.get("TAGS")),
        "eligibleEducation": _split(o.get("ELIGIBLE_EDUCATION")), "applyUrl": o.get("APPLY_URL") or "",
        "isDemoData": bool(o.get("IS_DEMO_DATA", True)),
    }
    if o.get("START_DATE"):
        rec["startDate"] = d(o["START_DATE"])
    for src, dst in (("MIN_CGPA", "minCgpa"), ("MIN_GRAD_YEAR", "minGradYear"), ("MAX_GRAD_YEAR", "maxGradYear")):
        if o.get(src) is not None:
            rec[dst] = float(o[src]) if src == "MIN_CGPA" else int(o[src])
    return rec


def _opp_from_convex(c: dict) -> dict:
    return normalize_opportunity({
        "OPPORTUNITY_ID": c["externalId"], "TITLE": c["title"], "ORGANIZATION": c["organization"],
        "CATEGORY": c["category"], "DESCRIPTION": c["description"], "LOCATION": c["location"], "MODE": c["mode"],
        "DEADLINE": c["deadline"], "START_DATE": c.get("startDate"), "STIPEND": c["stipend"],
        "REQUIRED_SKILLS": ",".join(c["requiredSkills"]), "TAGS": ",".join(c["tags"]),
        "ELIGIBLE_EDUCATION": ",".join(c["eligibleEducation"]), "MIN_CGPA": c.get("minCgpa"),
        "MIN_GRAD_YEAR": c.get("minGradYear"), "MAX_GRAD_YEAR": c.get("maxGradYear"),
        "APPLY_URL": c["applyUrl"], "IS_DEMO_DATA": c["isDemoData"],
    })


def _student_to_convex(st: dict) -> dict:
    return {
        "studentId": st["STUDENT_ID"], "fullName": st.get("FULL_NAME") or "",
        **({"email": st["EMAIL"]} if st.get("EMAIL") else {}),
        "educationLevel": st.get("EDUCATION_LEVEL") or "Undergraduate", "fieldOfStudy": st.get("FIELD_OF_STUDY") or "",
        "institution": st.get("INSTITUTION") or "", "graduationYear": int(st.get("GRADUATION_YEAR") or 2027),
        "cgpa": float(st.get("CGPA") or 0), "location": st.get("LOCATION") or "",
        "skills": _split(st.get("SKILLS")), "interests": _split(st.get("INTERESTS")),
        "careerGoal": st.get("CAREER_GOAL") or "",
    }


def _student_from_convex(c: dict) -> dict:
    return {
        "STUDENT_ID": c["externalId"], "FULL_NAME": c["fullName"], "EMAIL": c.get("email"),
        "EDUCATION_LEVEL": c["educationLevel"], "FIELD_OF_STUDY": c["fieldOfStudy"], "INSTITUTION": c["institution"],
        "GRADUATION_YEAR": c["graduationYear"], "CGPA": c["cgpa"], "LOCATION": c["location"],
        "SKILLS": ",".join(c["skills"]), "INTERESTS": ",".join(c.get("interests", [])), "CAREER_GOAL": c["careerGoal"],
    }


class ConvexStore:
    """Primary app store backed by Convex; same interface as SnowflakeStore / LocalStore."""

    backend = "convex"
    realtime = True

    def __init__(self, client: ConvexHTTP, snowflake_session=None):
        self.c = client
        self._sf = snowflake_session
        self.has_cortex = snowflake_session is not None

    # bootstrap -------------------------------------------------------------
    def ensure_seed(self) -> None:
        """Idempotently sync the labeled demo catalog and demo students into Convex."""
        if not self.c.query("opportunities:list"):
            items = [_opp_to_convex(normalize_opportunity(o)) for o in seed_opportunities()]
            self.c.mutation("sync:upsertOpportunities", items=items)
        existing = {s["externalId"] for s in self.c.query("students:list")}
        for s in DEMO_STUDENTS:
            if s["STUDENT_ID"] not in existing:
                self.c.mutation("students:upsert", **_student_to_convex(s))

    # opportunities ---------------------------------------------------------
    def list_opportunities(self) -> list[dict]:
        return [_opp_from_convex(o) for o in self.c.query("opportunities:list")]

    def search_opportunities(self, text: str = "", categories=None, modes=None, skills=None, open_on: str | None = None):
        args = {"text": text or "", "categories": categories or [], "modes": modes or [], "skills": skills or []}
        if open_on:
            args["openOnDate"] = open_on
        return [_opp_from_convex(o) for o in self.c.query("opportunities:search", **args)]

    # students --------------------------------------------------------------
    def list_students(self) -> list[dict]:
        return [{"STUDENT_ID": s["externalId"], "FULL_NAME": s["fullName"]} for s in self.c.query("students:list")]

    def get_student(self, student_id: str) -> dict | None:
        s = self.c.query("students:get", studentId=student_id)
        return _student_from_convex(s) if s else None

    def upsert_student(self, st: dict) -> None:
        self.c.mutation("students:upsert", **_student_to_convex({c: st.get(c) for c in STUDENT_FIELDS}))

    # saved -----------------------------------------------------------------
    def saved_ids(self, student_id: str) -> list[str]:
        return [r["opportunityId"] for r in self.c.query("saved:listForStudent", studentId=student_id)]

    def save(self, student_id: str, opp_id: str) -> None:
        self.c.mutation("saved:save", studentId=student_id, opportunityId=opp_id)

    def unsave(self, student_id: str, opp_id: str) -> None:
        self.c.mutation("saved:remove", studentId=student_id, opportunityId=opp_id)

    # applications ----------------------------------------------------------
    def applications(self, student_id: str) -> list[dict]:
        rows = self.c.query("applications:listForStudent", studentId=student_id)
        return [{"APPLICATION_ID": r["applicationId"], "STUDENT_ID": student_id, "OPPORTUNITY_ID": r["opportunityId"],
                 "STATUS": r["status"], "NOTES": r["notes"], "CREATED_AT": r["createdAt"], "UPDATED_AT": r["updatedAt"]}
                for r in rows]

    def add_application(self, student_id: str, opp_id: str, status: str = "Planning", notes: str = "") -> None:
        self.c.mutation("applications:create", studentId=student_id, opportunityId=opp_id, status=status, notes=notes)

    def update_application(self, app_id: str, student_id: str, status: str, notes: str) -> None:
        self.c.mutation("applications:updateStatus", studentId=student_id, applicationId=app_id, status=status,
                        notes=notes)

    def delete_application(self, app_id: str, student_id: str) -> None:
        self.c.mutation("applications:remove", studentId=student_id, applicationId=app_id)

    # dashboard / realtime --------------------------------------------------
    def dashboard_stats(self, student_id: str) -> dict:
        return self.c.query("dashboard:stats", studentId=student_id, today=date.today().isoformat())

    def notifications(self, student_id: str, limit: int = 8) -> list[dict]:
        return self.c.query("dashboard:notifications", studentId=student_id, limit=limit)

    def mark_notifications_read(self, student_id: str) -> None:
        self.c.mutation("dashboard:markNotificationsRead", studentId=student_id)

    def live_signature(self, student_id: str) -> tuple:
        s = self.dashboard_stats(student_id)
        return (s["savedCount"], s["applicationCount"], s["lastActivity"], s["unreadNotifications"])

    # AI ---------------------------------------------------------------------
    def ai_context(self, student_id: str) -> dict:
        return self.c.query("dashboard:aiContext", studentId=student_id)

    def log_interaction(self, student_id: str, question: str, response: str, engine: str, opp_ids: list[str]):
        self.c.mutation("dashboard:logInteraction", studentId=student_id, question=question[:2000],
                        response=response[:16000], engine=engine[:40], opportunityIds=list(opp_ids)[:20])

    def cortex_complete(self, model: str, prompt: str) -> str:
        if not self._sf:
            raise RuntimeError("Cortex is unavailable without a Snowflake session")
        from backend.repository import SnowflakeStore

        return SnowflakeStore(self._sf).cortex_complete(model, prompt)


def build_convex_store(snowflake_session=None) -> ConvexStore | None:
    load_env_local()
    url = os.getenv("CONVEX_URL", "").strip()
    key = os.getenv("PATHBRIDGE_SERVER_SECRET", "").strip()
    if not url or len(key) < 32 or settings.DATA_BACKEND == "local":
        return None
    try:
        store = ConvexStore(ConvexHTTP(url, key), snowflake_session)
        store.ensure_seed()
        return store
    except Exception:
        return None
