"""Export real (non-demo) open listings to web/data.json for the static Vercel site.

Usage: python -m collectors.export_web
"""
import json
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "opportunities_live.json"
OUT = ROOT / "web" / "data.json"
FIELDS = ["OPPORTUNITY_ID", "TITLE", "ORGANIZATION", "CATEGORY", "DESCRIPTION", "LOCATION", "MODE", "DEADLINE",
          "START_DATE", "STIPEND", "REQUIRED_SKILLS", "TAGS", "ELIGIBLE_EDUCATION", "ELIGIBILITY_TEXT", "THEMES",
          "TEAM_SIZE", "APPLY_URL", "SOURCE_NAME", "SOURCE_URL", "LAST_CHECKED_AT", "VERIFICATION"]


def main():
    today = date.today().isoformat()
    rows = json.loads(SRC.read_text(encoding="utf-8"))
    out = [{k: r.get(k) for k in FIELDS} for r in rows
           if not r.get("IS_DEMO_DATA") and (r.get("DEADLINE") or "") >= today
           and str(r.get("APPLY_URL", "")).startswith("https://")]
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({"generated": today, "items": out}, ensure_ascii=False), encoding="utf-8")
    print(f"Exported {len(out)} listings to {OUT}")


if __name__ == "__main__":
    main()
