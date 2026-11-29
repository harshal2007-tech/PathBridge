"""Data access layer.

Two interchangeable stores share one interface:
  * SnowflakeStore - Snowpark session (inside Streamlit in Snowflake or a configured local connection).
    Every statement uses bind parameters (qmark style) - user input is never concatenated into SQL.
  * LocalStore     - JSON file for offline development and demos without Snowflake access.
"""
from __future__ import annotations

import json
import os
import re
import threading
import uuid
from datetime import date, datetime

from config import settings
from database.seed_data import DEMO_STUDENTS, opportunities as seed_opportunities

STUDENT_FIELDS = [
    "STUDENT_ID", "FULL_NAME", "EMAIL", "EDUCATION_LEVEL", "FIELD_OF_STUDY", "INSTITUTION",
    "GRADUATION_YEAR", "CGPA", "LOCATION", "SKILLS", "INTERESTS", "CAREER_GOAL", "DEGREE", "BRANCH", "EDUCATION_YEAR",
]
ACCOUNT_FIELDS = ["ACCOUNT_ID", "LOGIN", "AUTH_PROVIDER", "PASSWORD_HASH", "STUDENT_ID", "FAILED_ATTEMPTS", "LOCKED_UNTIL"]


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12].upper()}"


def to_date(v):
    if v is None or v == "":
        return None
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    return date.fromisoformat(str(v)[:10])


def normalize_opportunity(rec: dict) -> dict:
    rec = dict(rec)
    rec["DEADLINE"] = to_date(rec.get("DEADLINE"))
    rec["START_DATE"] = to_date(rec.get("START_DATE"))
    for k in ("MIN_CGPA",):
        rec[k] = float(rec[k]) if rec.get(k) is not None else None
    for k in ("MIN_GRAD_YEAR", "MAX_GRAD_YEAR"):
        rec[k] = int(rec[k]) if rec.get(k) is not None else None
    rec.setdefault("VERIFICATION", "demo" if rec.get("IS_DEMO_DATA") else "unverified")
    rec["VERIFICATION"] = rec["VERIFICATION"] or ("demo" if rec.get("IS_DEMO_DATA") else "unverified")
    for k in ("SOURCE_NAME", "SOURCE_URL", "ELIGIBILITY_TEXT", "DOCUMENTS", "THEMES", "TEAM_SIZE", "URL_STATUS"):
        rec[k] = rec.get(k) or ""
    for k in ("COLLECTED_AT", "LAST_CHECKED_AT"):
        rec[k] = to_date(rec.get(k))
    return rec


def get_snowpark_session():
    """Return an active Snowpark session or None."""
    try:
        from snowflake.snowpark.context import get_active_session

        return get_active_session()
    except Exception:
        pass
    if settings.LOCAL_CONNECTION_NAME:
        try:
            from snowflake.snowpark import Session

            return Session.builder.configs({"connection_name": settings.LOCAL_CONNECTION_NAME}).create()
        except Exception:
            return None
    return None


class SnowflakeStore:
    backend = "snowflake"
    has_cortex = True
    realtime = False

    def __init__(self, session):
        self.s = session
        self.fq = settings.FQ

    def _rows(self, sql: str, params: list | None = None) -> list[dict]:
        return [r.as_dict() for r in self.s.sql(sql, params=params or []).collect()]

    def _exec(self, sql: str, params: list | None = None) -> None:
        self.s.sql(sql, params=params or []).collect()

    # Opportunities
    def list_opportunities(self) -> list[dict]:
        rows = self._rows(f"SELECT * FROM {self.fq}.OPPORTUNITIES ORDER BY DEADLINE")
        return [normalize_opportunity(r) for r in rows]

    # Students
    def list_students(self) -> list[dict]:
        return self._rows(f"SELECT {', '.join(STUDENT_FIELDS)} FROM {self.fq}.STUDENTS ORDER BY FULL_NAME")

    def get_student(self, student_id: str) -> dict | None:
        rows = self._rows(
            f"SELECT {', '.join(STUDENT_FIELDS)} FROM {self.fq}.STUDENTS WHERE STUDENT_ID = ?", [student_id]
        )
        return rows[0] if rows else None

    def upsert_student(self, st: dict) -> None:
        cols = STUDENT_FIELDS
        placeholders = ", ".join(f"? AS {c}" for c in cols)
        sets = ", ".join(f"t.{c} = s.{c}" for c in cols if c != "STUDENT_ID")
        self._exec(
            f"MERGE INTO {self.fq}.STUDENTS t USING (SELECT {placeholders}) s ON t.STUDENT_ID = s.STUDENT_ID "
            f"WHEN MATCHED THEN UPDATE SET {sets}, t.UPDATED_AT = CURRENT_TIMESTAMP() "
            f"WHEN NOT MATCHED THEN INSERT ({', '.join(cols)}) VALUES ({', '.join('s.' + c for c in cols)})",
            [st.get(c) for c in cols],
        )

    # Saved
    def saved_ids(self, student_id: str) -> list[str]:
        rows = self._rows(
            f"SELECT OPPORTUNITY_ID FROM {self.fq}.SAVED_OPPORTUNITIES WHERE STUDENT_ID = ? ORDER BY SAVED_AT DESC",
            [student_id],
        )
        return [r["OPPORTUNITY_ID"] for r in rows]

    def save(self, student_id: str, opp_id: str) -> None:
        self._exec(
            f"MERGE INTO {self.fq}.SAVED_OPPORTUNITIES t USING (SELECT ? AS SID, ? AS OID) s "
            "ON t.STUDENT_ID = s.SID AND t.OPPORTUNITY_ID = s.OID "
            "WHEN NOT MATCHED THEN INSERT (STUDENT_ID, OPPORTUNITY_ID) VALUES (s.SID, s.OID)",
            [student_id, opp_id],
        )

    def unsave(self, student_id: str, opp_id: str) -> None:
        self._exec(
            f"DELETE FROM {self.fq}.SAVED_OPPORTUNITIES WHERE STUDENT_ID = ? AND OPPORTUNITY_ID = ?",
            [student_id, opp_id],
        )

    # Applications
    def applications(self, student_id: str) -> list[dict]:
        return self._rows(
            f"SELECT APPLICATION_ID, STUDENT_ID, OPPORTUNITY_ID, STATUS, NOTES, CREATED_AT, UPDATED_AT "
            f"FROM {self.fq}.APPLICATIONS WHERE STUDENT_ID = ? ORDER BY UPDATED_AT DESC",
            [student_id],
        )

    def add_application(self, student_id: str, opp_id: str, status: str = "Planning", notes: str = "") -> None:
        existing = self._rows(
            f"SELECT 1 FROM {self.fq}.APPLICATIONS WHERE STUDENT_ID = ? AND OPPORTUNITY_ID = ?",
            [student_id, opp_id],
        )
        if existing:
            return
        self._exec(
            f"INSERT INTO {self.fq}.APPLICATIONS (APPLICATION_ID, STUDENT_ID, OPPORTUNITY_ID, STATUS, NOTES) "
            "VALUES (?, ?, ?, ?, ?)",
            [new_id("APP"), student_id, opp_id, status, notes],
        )

    def update_application(self, app_id: str, student_id: str, status: str, notes: str) -> None:
        self._exec(
            f"UPDATE {self.fq}.APPLICATIONS SET STATUS = ?, NOTES = ?, UPDATED_AT = CURRENT_TIMESTAMP() "
            "WHERE APPLICATION_ID = ? AND STUDENT_ID = ?",
            [status, notes, app_id, student_id],
        )

    def delete_application(self, app_id: str, student_id: str) -> None:
        self._exec(
            f"DELETE FROM {self.fq}.APPLICATIONS WHERE APPLICATION_ID = ? AND STUDENT_ID = ?",
            [app_id, student_id],
        )

    # AI
    def log_interaction(self, student_id: str, question: str, response: str, engine: str, opp_ids: list[str]):
        self._exec(
            f"INSERT INTO {self.fq}.AI_INTERACTIONS (INTERACTION_ID, STUDENT_ID, QUESTION, RESPONSE, ENGINE, OPPORTUNITY_IDS) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            [new_id("AI"), student_id, question[:2000], response[:16000], engine, ",".join(opp_ids)[:1000]],
        )

    # Accounts
    def get_account(self, login: str) -> dict | None:
        rows = self._rows(f"SELECT {', '.join(ACCOUNT_FIELDS)} FROM {self.fq}.STUDENT_ACCOUNTS WHERE LOGIN = ?",
                          [login])
        return rows[0] if rows else None

    def create_account(self, acc: dict) -> None:
        self._exec(
            f"INSERT INTO {self.fq}.STUDENT_ACCOUNTS (ACCOUNT_ID, LOGIN, AUTH_PROVIDER, PASSWORD_HASH, STUDENT_ID) "
            "VALUES (?, ?, ?, ?, ?)",
            [acc["ACCOUNT_ID"], acc["LOGIN"], acc["AUTH_PROVIDER"], acc.get("PASSWORD_HASH"), acc["STUDENT_ID"]],
        )

    def record_login(self, login: str, success: bool, locked_until=None) -> None:
        if success:
            self._exec(f"UPDATE {self.fq}.STUDENT_ACCOUNTS SET FAILED_ATTEMPTS = 0, LOCKED_UNTIL = NULL, "
                       "LAST_LOGIN_AT = CURRENT_TIMESTAMP() WHERE LOGIN = ?", [login])
        else:
            self._exec(f"UPDATE {self.fq}.STUDENT_ACCOUNTS SET FAILED_ATTEMPTS = FAILED_ATTEMPTS + 1, "
                       "LOCKED_UNTIL = ? WHERE LOGIN = ?", [locked_until, login])

    def cortex_complete(self, model: str, prompt: str) -> str:
        if not re.fullmatch(r"[a-z0-9][a-z0-9.\-]{1,40}", model or ""):
            raise ValueError("Invalid Cortex model name")
        rows = self.s.sql(f"SELECT AI_COMPLETE('{model}', ?) AS R", params=[prompt]).collect()
        return str(rows[0]["R"] or "").strip()


class LocalStore:
    """JSON-file store used when no Snowflake session is available."""

    backend = "local"
    has_cortex = False
    realtime = False
    _lock = threading.Lock()

    def __init__(self, path: str | None = None):
        self.path = path or settings.LOCAL_STORE_PATH
        path = self.path
        if not os.path.exists(path):
            os.makedirs(os.path.dirname(path), exist_ok=True)
            self._write({"students": DEMO_STUDENTS, "saved": [], "applications": [], "ai": []})

    def _read(self) -> dict:
        with open(self.path, encoding="utf-8") as f:
            return json.load(f)

    def _write(self, data: dict) -> None:
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=1, default=str)
        os.replace(tmp, self.path)

    def _update(self, fn):
        with self._lock:
            data = self._read()
            fn(data)
            self._write(data)

    def list_opportunities(self) -> list[dict]:
        recs = list(seed_opportunities())
        if os.path.exists(settings.LIVE_SNAPSHOT_PATH):  # real listings collected by collectors/run.py
            with open(settings.LIVE_SNAPSHOT_PATH, encoding="utf-8") as f:
                recs += json.load(f)
        return sorted((normalize_opportunity(o) for o in recs), key=lambda o: o["DEADLINE"] or date.max)

    # Accounts
    def get_account(self, login: str) -> dict | None:
        return next((a for a in self._read().get("accounts", []) if a["LOGIN"] == login), None)

    def create_account(self, acc: dict) -> None:
        def fn(d):
            accounts = d.setdefault("accounts", [])
            if any(a["LOGIN"] == acc["LOGIN"] for a in accounts):
                raise ValueError("Account already exists")
            accounts.append({**{k: acc.get(k) for k in ACCOUNT_FIELDS}, "FAILED_ATTEMPTS": 0, "LOCKED_UNTIL": None})

        self._update(fn)

    def record_login(self, login: str, success: bool, locked_until=None) -> None:
        def fn(d):
            for a in d.get("accounts", []):
                if a["LOGIN"] == login:
                    if success:
                        a.update(FAILED_ATTEMPTS=0, LOCKED_UNTIL=None)
                    else:
                        a.update(FAILED_ATTEMPTS=int(a.get("FAILED_ATTEMPTS") or 0) + 1, LOCKED_UNTIL=locked_until)

        self._update(fn)

    def list_students(self) -> list[dict]:
        return sorted(self._read()["students"], key=lambda s: s["FULL_NAME"])

    def get_student(self, student_id: str) -> dict | None:
        return next((s for s in self._read()["students"] if s["STUDENT_ID"] == student_id), None)

    def upsert_student(self, st: dict) -> None:
        rec = {c: st.get(c) for c in STUDENT_FIELDS}

        def fn(d):
            d["students"] = [s for s in d["students"] if s["STUDENT_ID"] != rec["STUDENT_ID"]] + [rec]

        self._update(fn)

    def saved_ids(self, student_id: str) -> list[str]:
        return [s["OPPORTUNITY_ID"] for s in reversed(self._read()["saved"]) if s["STUDENT_ID"] == student_id]

    def save(self, student_id: str, opp_id: str) -> None:
        def fn(d):
            if not any(s["STUDENT_ID"] == student_id and s["OPPORTUNITY_ID"] == opp_id for s in d["saved"]):
                d["saved"].append({"STUDENT_ID": student_id, "OPPORTUNITY_ID": opp_id, "SAVED_AT": datetime.now()})

        self._update(fn)

    def unsave(self, student_id: str, opp_id: str) -> None:
        def fn(d):
            d["saved"] = [s for s in d["saved"] if not (s["STUDENT_ID"] == student_id and s["OPPORTUNITY_ID"] == opp_id)]

        self._update(fn)

    def applications(self, student_id: str) -> list[dict]:
        apps = [a for a in self._read()["applications"] if a["STUDENT_ID"] == student_id]
        return sorted(apps, key=lambda a: str(a["UPDATED_AT"]), reverse=True)

    def add_application(self, student_id: str, opp_id: str, status: str = "Planning", notes: str = "") -> None:
        def fn(d):
            if any(a["STUDENT_ID"] == student_id and a["OPPORTUNITY_ID"] == opp_id for a in d["applications"]):
                return
            now = datetime.now()
            d["applications"].append({
                "APPLICATION_ID": new_id("APP"), "STUDENT_ID": student_id, "OPPORTUNITY_ID": opp_id,
                "STATUS": status, "NOTES": notes, "CREATED_AT": now, "UPDATED_AT": now,
            })

        self._update(fn)

    def update_application(self, app_id: str, student_id: str, status: str, notes: str) -> None:
        def fn(d):
            for a in d["applications"]:
                if a["APPLICATION_ID"] == app_id and a["STUDENT_ID"] == student_id:
                    a.update(STATUS=status, NOTES=notes, UPDATED_AT=datetime.now())

        self._update(fn)

    def delete_application(self, app_id: str, student_id: str) -> None:
        def fn(d):
            d["applications"] = [
                a for a in d["applications"] if not (a["APPLICATION_ID"] == app_id and a["STUDENT_ID"] == student_id)
            ]

        self._update(fn)

    def log_interaction(self, student_id: str, question: str, response: str, engine: str, opp_ids: list[str]):
        def fn(d):
            d["ai"] = (d["ai"] + [{
                "STUDENT_ID": student_id, "QUESTION": question, "ENGINE": engine,
                "OPPORTUNITY_IDS": ",".join(opp_ids), "CREATED_AT": datetime.now(),
            }])[-200:]

        self._update(fn)

    def cortex_complete(self, model: str, prompt: str) -> str:
        raise RuntimeError("Cortex is unavailable without a Snowflake session")


def build_store():
    session = get_snowpark_session()
    if settings.DATA_BACKEND in ("auto", "convex"):
        from backend.convex_store import build_convex_store

        cx = build_convex_store(session)
        if cx is not None:
            return cx
    if session is not None and settings.DATA_BACKEND != "local":
        try:
            session.sql(f"SELECT 1 FROM {settings.FQ}.OPPORTUNITIES LIMIT 1").collect()
            return SnowflakeStore(session)
        except Exception:
            pass
    return LocalStore()
