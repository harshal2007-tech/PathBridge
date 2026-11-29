"""Personalized recommendation engine.

Weighted, explainable scoring that compares a student's education, skills, interests and
career goal with each opportunity's requirements. No external calls.
"""
from __future__ import annotations

import re
from datetime import date

from ai_engine.eligibility import check, norm_set, split_list

WEIGHTS = {"skills": 40, "interests": 25, "goal": 15, "eligibility": 20}
_STOP = {"a", "an", "the", "at", "in", "of", "and", "or", "to", "for", "with", "on", "become", "be", "company", "work"}


def tokens(text) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9+#/]+", str(text or "").lower()) if len(t) > 1 and t not in _STOP}


def score(student: dict, opp: dict, today: date | None = None) -> dict:
    today = today or date.today()
    reasons = []

    req = norm_set(opp.get("REQUIRED_SKILLS"))
    have = norm_set(student.get("SKILLS"))
    if req:
        overlap = req & have
        s_skill = len(overlap) / len(req)
        if overlap:
            names = [s for s in split_list(opp.get("REQUIRED_SKILLS")) if s.lower() in overlap]
            reasons.append(f"Matches your skills: {', '.join(names)}")
    else:
        s_skill = 0.6  # open to all skill levels

    tags = norm_set(opp.get("TAGS"))
    interests = norm_set(student.get("INTERESTS"))
    tag_tokens = set().union(*(tokens(t) for t in tags)) if tags else set()
    int_tokens = set().union(*(tokens(i) for i in interests)) if interests else set()
    direct = tags & interests
    if tags and interests:
        s_int = min(1.0, (len(direct) + 0.5 * len((tag_tokens & int_tokens))) / max(1, min(len(tags), len(interests))))
    else:
        s_int = 0.0
    if direct:
        names = [t for t in split_list(opp.get("TAGS")) if t.lower() in direct]
        reasons.append(f"Aligned with your interests: {', '.join(names)}")

    goal_tokens = tokens(student.get("CAREER_GOAL")) | tokens(student.get("FIELD_OF_STUDY"))
    opp_tokens = tokens(opp.get("TITLE")) | tokens(opp.get("DESCRIPTION")) | tag_tokens | tokens(opp.get("REQUIRED_SKILLS"))
    goal_hits = goal_tokens & opp_tokens
    s_goal = min(1.0, len(goal_hits) / 3)
    if goal_hits:
        reasons.append("Supports your career goal")

    elig = check(student, opp, today)
    hard = [c for c in elig["checks"] if c["hard"]]
    s_elig = (sum(c["passed"] for c in hard) / len(hard)) if hard else 1.0

    total = (WEIGHTS["skills"] * s_skill + WEIGHTS["interests"] * s_int
             + WEIGHTS["goal"] * s_goal + WEIGHTS["eligibility"] * s_elig)
    if not elig["eligible"]:
        total *= 0.6
    elif opp.get("DEADLINE") and 0 <= (opp["DEADLINE"] - today).days <= 21:
        reasons.append("Deadline coming up soon")

    if (student.get("LOCATION") or "").lower() == (opp.get("LOCATION") or "").lower() and opp.get("LOCATION"):
        total = min(100, total + 3)
        reasons.append(f"Located in {opp['LOCATION']}")
    elif opp.get("MODE") == "Online":
        reasons.append("Available online")

    return {"score": round(min(100, total)), "reasons": reasons[:4], "eligible": elig["eligible"]}


def recommend(student: dict, opps: list[dict], k: int = 6, include_ineligible: bool = False,
              today: date | None = None) -> list[dict]:
    today = today or date.today()
    ranked = []
    for o in opps:
        if o.get("DEADLINE") and o["DEADLINE"] < today:
            continue
        r = score(student, o, today)
        if r["eligible"] or include_ineligible:
            ranked.append({**o, "MATCH": r["score"], "REASONS": r["reasons"], "ELIGIBLE": r["eligible"]})
    ranked.sort(key=lambda x: (-x["MATCH"], x.get("DEADLINE") or date.max))
    return ranked[:k]


def search(opps: list[dict], query: str = "", categories: list[str] | None = None, skills: list[str] | None = None,
           modes: list[str] | None = None, student: dict | None = None, eligible_only: bool = False,
           hide_closed: bool = True, sort: str = "Deadline (soonest)", today: date | None = None) -> list[dict]:
    today = today or date.today()
    q = tokens(query)
    out = []
    for o in opps:
        if hide_closed and o.get("DEADLINE") and o["DEADLINE"] < today:
            continue
        if categories and o.get("CATEGORY") not in categories:
            continue
        if modes and o.get("MODE") not in modes:
            continue
        if skills:
            req = norm_set(o.get("REQUIRED_SKILLS"))
            if not req & {s.lower() for s in skills}:
                continue
        hay = " ".join(str(o.get(f) or "") for f in ("TITLE", "ORGANIZATION", "DESCRIPTION", "TAGS",
                                                     "REQUIRED_SKILLS", "LOCATION", "CATEGORY")).lower()
        if q and not all(t in hay for t in q):
            continue
        rec = dict(o)
        if student:
            r = score(student, o, today)
            rec.update(MATCH=r["score"], REASONS=r["reasons"], ELIGIBLE=r["eligible"])
            if eligible_only and not r["eligible"]:
                continue
        out.append(rec)
    if sort == "Best match" and student:
        out.sort(key=lambda x: -x.get("MATCH", 0))
    elif sort == "Deadline (latest)":
        out.sort(key=lambda x: x.get("DEADLINE") or date.min, reverse=True)
    else:
        out.sort(key=lambda x: x.get("DEADLINE") or date.max)
    return out


def all_skills(opps: list[dict]) -> list[str]:
    return sorted({s for o in opps for s in split_list(o.get("REQUIRED_SKILLS"))})
