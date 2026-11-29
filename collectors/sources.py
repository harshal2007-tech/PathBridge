"""Source connectors. Each returns normalized PathBridge opportunity records.

Only public endpoints that robots.txt permits are used. Descriptions are short excerpts; the full
listing always stays on (and links to) the original source.
"""
from __future__ import annotations

import re
from datetime import datetime

from collectors.http import excerpt, fetch_json, iso_date, now_iso, stable_id

ALL_EDU = "High School,Undergraduate,Postgraduate,Graduate"

# Unstop eligibility filter names -> PathBridge education levels (None = not open to students)
_UNSTOP_ELIG = {
    "undergraduate": "Undergraduate", "postgraduate": "Postgraduate", "engineering students": "Undergraduate,Postgraduate",
    "mba students": "Postgraduate", "school students": "High School", "fresher": "Graduate",
    "all": ALL_EDU, "everyone": ALL_EDU, "arts, commerce, sciences & others": "Undergraduate,Postgraduate",
}


def _record(**kw) -> dict:
    base = {
        "OPPORTUNITY_ID": None, "TITLE": "", "ORGANIZATION": "", "CATEGORY": "", "DESCRIPTION": "", "LOCATION": "",
        "MODE": "Online", "DEADLINE": None, "START_DATE": None, "STIPEND": "", "REQUIRED_SKILLS": "", "TAGS": "",
        "ELIGIBLE_EDUCATION": "", "MIN_CGPA": None, "MIN_GRAD_YEAR": None, "MAX_GRAD_YEAR": None, "APPLY_URL": "",
        "IS_DEMO_DATA": False, "SOURCE_NAME": "", "SOURCE_URL": "", "COLLECTED_AT": now_iso(),
        "LAST_CHECKED_AT": now_iso(), "VERIFICATION": "source_listed", "ELIGIBILITY_TEXT": "", "DOCUMENTS": "",
        "THEMES": "", "TEAM_SIZE": "", "URL_STATUS": None,
    }
    base.update(kw)
    return base


# ----------------------------------------------------------------------------- Unstop
UNSTOP_API = "https://unstop.com/api/public/opportunity/search-result?opportunity={t}&per_page={n}&page={p}&oppstatus=open"
UNSTOP_TYPES = {  # unstop type -> (PathBridge category, pages)
    "hackathons": ("Hackathons", 2), "internships": ("Internships", 2), "jobs": ("Jobs", 2),
    "scholarships": ("Scholarships", 1), "workshops": ("Events", 1), "conferences": ("Events", 1),
    "competitions": ("Competitions", 1),
}


def _money(amount, currency="fa-rupee") -> str:
    sym = "INR " if "rupee" in str(currency) else ("USD " if "dollar" in str(currency) else "")
    return f"{sym}{int(amount):,}"


def _unstop_one(o: dict, category: str) -> dict | None:
    filters = [f.get("name", "") for f in (o.get("filters") or []) if f.get("type") == "eligible"]
    levels = sorted({lvl for f in filters for lvl in (_UNSTOP_ELIG.get(f.lower()) or "").split(",") if lvl})
    if filters and not levels:  # e.g. "Experienced Professionals" only -> not a student opportunity
        return None
    jd = o.get("jobDetail") or {}
    stipend = ""
    if jd.get("show_salary") and (jd.get("max_salary") or jd.get("min_salary")):
        lo, hi = jd.get("min_salary"), jd.get("max_salary")
        rng = f"{_money(lo, jd.get('currency'))} - {_money(hi, jd.get('currency'))}" if lo and hi and lo != hi \
            else _money(hi or lo, jd.get("currency"))
        stipend = f"{rng} / {jd.get('pay_in') or 'period'}".replace("monthly", "month").replace("yearly", "year")
    cash = sum((p.get("cash") or 0) for p in (o.get("prizes") or []) if isinstance(p.get("cash"), (int, float)))
    if cash and not stipend:
        stipend = f"Prizes worth {_money(cash, (o.get('prizes') or [{}])[0].get('currency'))}"
    reg = o.get("regnRequirements") or {}
    team = ""
    if reg.get("max_team_size"):
        mn, mx = reg.get("min_team_size") or 1, reg["max_team_size"]
        team = f"{mn}-{mx} members" if mx != mn else ("Individual" if mx == 1 else f"{mx} members")
    addr = o.get("address_with_country_logo") or {}
    locs = [(l.get("city", "") if isinstance(l, dict) else str(l)) for l in (jd.get("locations") or [])[:2]]
    city = addr.get("city") or ", ".join(x for x in locs if x)
    region = (o.get("region") or "online").lower()
    mode = {"online": "Online", "offline": "Onsite", "hybrid": "Hybrid"}.get(region, "Online")
    skills = [s.get("skill_name") or s.get("skill") for s in (o.get("required_skills") or [])][:8]
    funcs = [w.get("name") for w in (o.get("workfunction") or [])][:4]
    deadline = iso_date(reg.get("end_regn_dt")) or iso_date(o.get("end_date"))
    url = o.get("seo_url") or f"https://unstop.com/{o.get('public_url', '')}"
    if not deadline or not url.startswith("https://unstop.com/"):
        return None
    org = (o.get("organisation") or {}).get("name") or "Unstop organizer"
    return _record(
        OPPORTUNITY_ID=stable_id("UNS", str(o["id"])), TITLE=excerpt(o.get("title"), 200), ORGANIZATION=org,
        CATEGORY=category, DESCRIPTION=excerpt(o.get("details")), LOCATION=city or ("Online" if mode == "Online" else "India"),
        MODE=mode, DEADLINE=deadline, START_DATE=iso_date(reg.get("start_regn_dt")), STIPEND=stipend,
        REQUIRED_SKILLS=",".join(s for s in skills if s), TAGS=",".join(f for f in funcs if f),
        ELIGIBLE_EDUCATION=",".join(levels) if levels else ALL_EDU,
        ELIGIBILITY_TEXT="; ".join(filters) or "Open to all", THEMES=",".join(f for f in funcs if f), TEAM_SIZE=team,
        APPLY_URL=url, SOURCE_NAME="Unstop", SOURCE_URL=url,
    )


def unstop(per_page: int = 30) -> list[dict]:
    out = []
    for t, (category, pages) in UNSTOP_TYPES.items():
        for p in range(1, pages + 1):
            data = fetch_json(UNSTOP_API.format(t=t, n=per_page, p=p))["data"]
            for o in data.get("data", []):
                rec = _unstop_one(o, category)
                if rec:
                    out.append(rec)
            if p >= (data.get("last_page") or 1):
                break
    return out


# ----------------------------------------------------------------------------- Devpost
DEVPOST_API = "https://devpost.com/api/hackathons?status[]=upcoming&status[]=open&page={p}"


def _devpost_end(dates: str) -> str | None:
    # "Oct 30 - Dec 04, 2026" | "Dec 01 - 05, 2026" | "Nov 20, 2026 - Jan 10, 2027"
    m = re.search(r"([A-Z][a-z]{2})?\s*(\d{1,2}),\s*(\d{4})\s*$", dates or "")
    if not m:
        return None
    month = m.group(1) or re.findall(r"[A-Z][a-z]{2}", dates)[-1]
    try:
        return datetime.strptime(f"{month} {m.group(2)} {m.group(3)}", "%b %d %Y").date().isoformat()
    except ValueError:
        return None


def devpost(pages: int = 3) -> list[dict]:
    out = []
    for p in range(1, pages + 1):
        items = fetch_json(DEVPOST_API.format(p=p)).get("hackathons", [])
        for h in items:
            if h.get("invite_only"):
                continue
            url = h.get("url") or ""
            deadline = _devpost_end(h.get("submission_period_dates"))
            if not url.startswith("https://") or not deadline:
                continue
            loc = (h.get("displayed_location") or {}).get("location") or "Online"
            themes = [t.get("name") for t in (h.get("themes") or [])][:5]
            prize = excerpt(h.get("prize_amount"), 60)
            out.append(_record(
                OPPORTUNITY_ID=stable_id("DVP", str(h["id"])), TITLE=excerpt(h.get("title"), 200),
                ORGANIZATION=h.get("organization_name") or "Devpost organizer", CATEGORY="Hackathons",
                DESCRIPTION=f"Hackathon on Devpost. Submission period: {h.get('submission_period_dates')}. "
                            f"{h.get('registrations_count', 0):,} participants registered.",
                LOCATION=loc, MODE="Online" if loc.lower() == "online" else "Onsite", DEADLINE=deadline,
                STIPEND=f"Prize pool {prize}" if prize and prize not in ("$0", "0") else "Non-cash prizes",
                TAGS=",".join(t for t in themes if t), THEMES=",".join(t for t in themes if t),
                ELIGIBLE_EDUCATION=ALL_EDU, ELIGIBILITY_TEXT="See official rules on Devpost",
                APPLY_URL=url, SOURCE_NAME="Devpost", SOURCE_URL=url,
            ))
        if len(items) < 9:
            break
    return out


# ----------------------------------------------------------------------------- Hack Club
HACKCLUB_API = "https://hackathons.hackclub.com/api/events/upcoming"


def hackclub() -> list[dict]:
    out = []
    for e in fetch_json(HACKCLUB_API):
        url = e.get("website") or ""
        start = iso_date(e.get("start"))
        if not url.startswith("https://") or not start:
            continue
        mode = "Online" if e.get("virtual") else ("Hybrid" if e.get("hybrid") else "Onsite")
        loc = ", ".join(x for x in (e.get("city"), e.get("country")) if x) or "Online"
        out.append(_record(
            OPPORTUNITY_ID=stable_id("HCB", str(e["id"])), TITLE=excerpt(e.get("name"), 200),
            ORGANIZATION="Hack Club community event", CATEGORY="Hackathons",
            DESCRIPTION=f"High-school hackathon listed on Hack Club's public hackathon directory. Runs {start}"
                        f" to {iso_date(e.get('end')) or start}.",
            LOCATION=loc, MODE=mode, DEADLINE=start, START_DATE=start, STIPEND="See event website",
            TAGS="High School,Community", THEMES="Community", ELIGIBLE_EDUCATION="High School",
            ELIGIBILITY_TEXT="Primarily for high-school students (see event website)",
            APPLY_URL=url, SOURCE_NAME="Hack Club", SOURCE_URL="https://hackathons.hackclub.com/",
        ))
    return out


CONNECTORS = {"Unstop": unstop, "Devpost": devpost, "Hack Club": hackclub}

# Sources reviewed but not machine-collected (shown to students as official links instead).
LINK_ONLY_SOURCES = [
    {"name": "National Scholarship Portal (Govt. of India)", "url": "https://scholarships.gov.in/",
     "kind": "Scholarships", "reason": "No public feed; robots.txt unreachable to automated clients"},
    {"name": "AICTE Scholarships & Schemes", "url": "https://www.aicte-india.org/schemes/students-development-schemes",
     "kind": "Scholarships", "reason": "No public feed; site blocks automated clients"},
    {"name": "Buddy4Study", "url": "https://www.buddy4study.com/scholarships", "kind": "Scholarships",
     "reason": "Listings render client-side via private APIs; linked, not collected"},
    {"name": "HackLoop", "url": "https://hackloop.tech/", "kind": "Hackathons",
     "reason": "robots.txt disallows /api/; linked, not collected"},
    {"name": "Major League Hacking (MLH)", "url": "https://mlh.io/seasons/2027/events", "kind": "Hackathons",
     "reason": "No public API; linked, not collected"},
]
