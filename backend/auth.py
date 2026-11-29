"""Student authentication.

Two providers, both server-side:
  * "snowflake": inside Streamlit in Snowflake the viewer is already authenticated by Snowflake SSO;
    `st.user.user_name` identifies them and is mapped to exactly one student profile.
  * "password": email + password accounts for standalone runs. Passwords are hashed with
    PBKDF2-HMAC-SHA256 (310k iterations, 16-byte random salt) and verified in constant time.
    Repeated failures lock the account temporarily. Plain-text passwords are never stored or logged.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta

from backend.repository import new_id, to_date
from config import settings

EMAIL_RE = re.compile(r"^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,24}$")


class AuthError(Exception):
    pass


def hash_password(password: str, iterations: int = settings.PBKDF2_ITERATIONS) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iterations)
    return f"pbkdf2_sha256${iterations}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, iters, salt_b64, hash_b64 = stored.split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode(), base64.b64decode(salt_b64), int(iters))
        return hmac.compare_digest(dk, base64.b64decode(hash_b64))
    except Exception:
        return False


_DUMMY_HASH = hash_password(secrets.token_hex(8), 1000)


def validate_password(pw: str) -> None:
    if len(pw) < 8 or len(pw) > 128:
        raise AuthError("Password must be 8-128 characters.")
    if not (re.search(r"[A-Za-z]", pw) and re.search(r"\d", pw)):
        raise AuthError("Password must contain letters and numbers.")


def normalize_email(email: str) -> str:
    email = (email or "").strip().lower()
    if not EMAIL_RE.match(email):
        raise AuthError("Enter a valid email address.")
    return email


def register(store, full_name: str, email: str, password: str) -> str:
    """Create a student profile + password account. Returns STUDENT_ID."""
    name = (full_name or "").strip()[:120]
    if len(name) < 2:
        raise AuthError("Enter your full name.")
    login = normalize_email(email)
    validate_password(password)
    if store.get_account(login):
        raise AuthError("An account with this email already exists. Please sign in.")
    student_id = new_id("STU")
    store.upsert_student({"STUDENT_ID": student_id, "FULL_NAME": name, "EMAIL": login,
                          "EDUCATION_LEVEL": "Undergraduate", "GRADUATION_YEAR": datetime.now().year + 2, "CGPA": None})
    store.create_account({"ACCOUNT_ID": new_id("ACC"), "LOGIN": login, "AUTH_PROVIDER": "password",
                          "PASSWORD_HASH": hash_password(password), "STUDENT_ID": student_id})
    return student_id


def login(store, email: str, password: str) -> str:
    """Verify credentials. Returns STUDENT_ID or raises AuthError with a generic message."""
    generic = AuthError("Incorrect email or password.")
    try:
        email = normalize_email(email)
    except AuthError:
        raise generic from None
    acc = store.get_account(email)
    if not acc or acc.get("AUTH_PROVIDER") != "password":
        verify_password(password, _DUMMY_HASH)  # equalize timing for unknown accounts
        raise generic
    locked = acc.get("LOCKED_UNTIL")
    if locked:
        locked_dt = locked if isinstance(locked, datetime) else datetime.fromisoformat(str(locked))
        if locked_dt > datetime.now():
            raise AuthError("Too many failed attempts. Try again in a few minutes.")
    if not verify_password(password, acc.get("PASSWORD_HASH") or ""):
        fails = int(acc.get("FAILED_ATTEMPTS") or 0) + 1
        until = (datetime.now() + timedelta(minutes=settings.LOCKOUT_MINUTES)) if fails >= settings.MAX_FAILED_LOGINS else None
        store.record_login(email, False, until.isoformat(sep=" ") if until else None)
        raise generic
    store.record_login(email, True)
    return acc["STUDENT_ID"]


def snowflake_identity() -> str | None:
    """Snowflake username of the viewer when running inside Streamlit in Snowflake."""
    try:
        from snowflake.snowpark.context import get_active_session

        get_active_session()
    except Exception:
        return None
    try:
        import streamlit as st

        name = getattr(st.user, "user_name", None) or st.user.get("user_name")
        return str(name).upper()[:200] if name else None
    except Exception:
        return None


def sso_login(store, user_name: str) -> str:
    """Map a Snowflake-authenticated viewer to their own student profile (created on first visit)."""
    login_key = f"snowflake:{user_name}"
    acc = store.get_account(login_key)
    if acc:
        store.record_login(login_key, True)
        return acc["STUDENT_ID"]
    student_id = new_id("STU")
    store.upsert_student({"STUDENT_ID": student_id, "FULL_NAME": user_name.title(), "EDUCATION_LEVEL": "Undergraduate",
                          "GRADUATION_YEAR": datetime.now().year + 2})
    store.create_account({"ACCOUNT_ID": new_id("ACC"), "LOGIN": login_key, "AUTH_PROVIDER": "snowflake",
                          "PASSWORD_HASH": None, "STUDENT_ID": student_id})
    return student_id


__all__ = ["AuthError", "register", "login", "sso_login", "snowflake_identity", "hash_password", "verify_password",
           "to_date"]
