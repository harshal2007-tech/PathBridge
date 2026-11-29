"""Deterministic career roadmap generator."""
from __future__ import annotations

from collections import Counter
from datetime import date

from ai_engine.eligibility import missing_skills
from ai_engine.recommender import recommend

_LEARN_CATS = {"Courses and Certifications", "Mentorship Programs", "Events"}
_DO_CATS = {"Hackathons", "Scholarships"}
_CAREER_CATS = {"Internships", "Jobs"}


def build(student: dict, opps: list[dict], today: date | None = None) -> dict:
    today = today or date.today()
    pool = recommend(student, opps, k=len(opps), include_ineligible=True, today=today)
    career = [o for o in pool if o["CATEGORY"] in _CAREER_CATS][:4]

    gaps = Counter()
    for o in career + [o for o in pool if o["CATEGORY"] in _DO_CATS][:3]:
        for s in missing_skills(student, o):
            if s.lower() not in {"academic excellence", "research"}:
                gaps[s] += 1
    skill_gaps = [s for s, _ in gaps.most_common(5)]

    def pick(cats, n, eligible=True):
        return [o for o in pool if o["CATEGORY"] in cats and (o["ELIGIBLE"] or not eligible)][:n]

    phases = [
        {"name": "Phase 1 - Build foundations", "window": "Next 30 days",
         "goal": "Close your top skill gaps and grow your network.",
         "actions": [f"Learn {s}" for s in skill_gaps[:3]] or ["Deepen your strongest skill with a portfolio project"],
         "opportunities": pick(_LEARN_CATS, 3)},
        {"name": "Phase 2 - Prove it", "window": "1-3 months",
         "goal": "Ship projects and win recognition that recruiters notice.",
         "actions": ["Compete in a hackathon with a team", "Publish one project on GitHub with a clear README",
                     "Apply for at least one scholarship or grant"],
         "opportunities": pick(_DO_CATS, 3)},
        {"name": "Phase 3 - Launch your career", "window": "3-6 months",
         "goal": student.get("CAREER_GOAL") or "Land a role aligned with your interests.",
         "actions": ["Tailor your resume to each role", "Request mock interviews from a mentor",
                     "Track every application in PathBridge"],
         "opportunities": pick(_CAREER_CATS, 3, eligible=False)},
    ]
    readiness = round(sum(o["MATCH"] for o in career) / len(career)) if career else 0
    return {"skill_gaps": skill_gaps, "phases": phases, "readiness": readiness}
