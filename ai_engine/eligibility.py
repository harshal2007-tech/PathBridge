"""Rule-based eligibility checker. Pure Python, deterministic."""
from __future__ import annotations

from datetime import date


def split_list(value) -> list[str]:
    if not value:
        return []
    return [v.strip() for v in str(value).split(",") if v.strip()]


def norm_set(value) -> set[str]:
    return {v.lower() for v in split_list(value)}


def check(student: dict, opp: dict, today: date | None = None) -> dict:
    """Return {'eligible': bool, 'score': 0-100, 'checks': [{label, passed, detail, hard}]}."""
    today = today or date.today()
    checks = []

    edu_allowed = split_list(opp.get("ELIGIBLE_EDUCATION"))
    edu = student.get("EDUCATION_LEVEL") or ""
    if edu_allowed:
        ok = edu in edu_allowed
        checks.append({"label": "Education level", "passed": ok, "hard": True,
                       "detail": f"You: {edu or 'not set'} | Accepted: {', '.join(edu_allowed)}"})

    min_cgpa = opp.get("MIN_CGPA")
    if min_cgpa is not None:
        cgpa = student.get("CGPA")
        ok = cgpa is not None and float(cgpa) >= float(min_cgpa)
        checks.append({"label": "Minimum CGPA", "passed": ok, "hard": True,
                       "detail": f"You: {cgpa if cgpa is not None else 'not set'} | Required: {min_cgpa}"})

    gy = student.get("GRADUATION_YEAR")
    lo, hi = opp.get("MIN_GRAD_YEAR"), opp.get("MAX_GRAD_YEAR")
    if lo is not None or hi is not None:
        ok = gy is not None and (lo is None or int(gy) >= lo) and (hi is None or int(gy) <= hi)
        window = f"{lo or 'any'} - {hi or 'any'}"
        checks.append({"label": "Graduation year", "passed": ok, "hard": True,
                       "detail": f"You: {gy or 'not set'} | Window: {window}"})

    deadline = opp.get("DEADLINE")
    if deadline:
        days = (deadline - today).days
        ok = days >= 0
        checks.append({"label": "Application window", "passed": ok, "hard": True,
                       "detail": f"{days} days left" if ok else f"Closed {-days} days ago"})

    req = split_list(opp.get("REQUIRED_SKILLS"))
    if req:
        have = norm_set(student.get("SKILLS"))
        matched = [s for s in req if s.lower() in have]
        coverage = len(matched) / len(req)
        missing = [s for s in req if s.lower() not in have]
        checks.append({"label": "Skills coverage", "passed": coverage >= 0.5, "hard": False,
                       "detail": f"{len(matched)}/{len(req)} matched" + (f" | Build: {', '.join(missing)}" if missing else "")})

    hard_ok = all(c["passed"] for c in checks if c["hard"])
    score = round(100 * sum(c["passed"] for c in checks) / len(checks)) if checks else 100
    return {"eligible": hard_ok, "score": score, "checks": checks}


def missing_skills(student: dict, opp: dict) -> list[str]:
    have = norm_set(student.get("SKILLS"))
    return [s for s in split_list(opp.get("REQUIRED_SKILLS")) if s.lower() not in have]
