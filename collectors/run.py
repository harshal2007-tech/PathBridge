"""Collect, clean and store real opportunities.

Usage (from the project root):
    python -m collectors.run              # collect + write snapshot + generate database/live_seed.sql
    python -m collectors.run --no-links   # skip outbound link checks

Outputs:
    data/opportunities_live.json   snapshot used by the app (merged with existing records, never wiping them)
    data/collection_report.json    per-source counts and data-quality findings
    database/live_seed.sql         idempotent MERGE into PATHBRIDGE_DB.APP.OPPORTUNITIES
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from collectors.http import check_url, now_iso, today
from collectors.sources import CONNECTORS, LINK_ONLY_SOURCES

ROOT = Path(__file__).resolve().parent.parent
SNAPSHOT = ROOT / "data" / "opportunities_live.json"
REPORT = ROOT / "data" / "collection_report.json"
SQL_OUT = ROOT / "database" / "live_seed.sql"
REQUIRED = ("TITLE", "ORGANIZATION", "CATEGORY", "DEADLINE", "APPLY_URL")
STALE_DAYS = 14


def _key(r: dict) -> str:
    norm = lambda s: re.sub(r"[^a-z0-9]", "", str(s).lower())  # noqa: E731
    return f"{norm(r['TITLE'])}|{norm(r['ORGANIZATION'])}"


def collect(check_links: bool = True) -> tuple[list[dict], dict]:
    report = {"run_at": now_iso(), "sources": {}, "link_only_sources": LINK_ONLY_SOURCES}
    fresh: list[dict] = []
    for name, fn in CONNECTORS.items():
        try:
            rows = fn()
            report["sources"][name] = {"status": "ok", "collected": len(rows)}
            fresh.extend(rows)
        except Exception as e:  # one failing source never breaks the refresh
            report["sources"][name] = {"status": "error", "error": f"{type(e).__name__}: {str(e)[:160]}"}

    # Preserve existing records: start from the previous snapshot and update/insert.
    existing = json.loads(SNAPSHOT.read_text(encoding="utf-8")) if SNAPSHOT.exists() else []
    by_id = {r["OPPORTUNITY_ID"]: r for r in existing}
    seen_keys = {}
    dupes = 0
    for r in fresh:
        k = _key(r)
        if k in seen_keys and seen_keys[k] != r["OPPORTUNITY_ID"]:
            dupes += 1
            continue
        seen_keys[k] = r["OPPORTUNITY_ID"]
        prev = by_id.get(r["OPPORTUNITY_ID"])
        if prev:
            r["COLLECTED_AT"] = prev.get("COLLECTED_AT", r["COLLECTED_AT"])
        by_id[r["OPPORTUNITY_ID"]] = r

    t = today().isoformat()
    fresh_ids = {r["OPPORTUNITY_ID"] for r in fresh}
    quality = {"duplicates_skipped": dupes, "expired": 0, "missing_fields": 0, "stale": 0, "broken_links": 0,
               "links_checked": 0}
    for r in by_id.values():
        missing = [f for f in REQUIRED if not r.get(f)]
        if missing:
            quality["missing_fields"] += 1
            r["VERIFICATION"] = "unverified"
        if r.get("DEADLINE") and r["DEADLINE"] < t:
            quality["expired"] += 1
            r["VERIFICATION"] = "expired"
        elif r["OPPORTUNITY_ID"] not in fresh_ids:
            quality["stale"] += 1  # no longer returned by its source; kept but marked
            r["VERIFICATION"] = "unverified"

    if check_links:  # third-party websites (Unstop/Devpost URLs come straight from their own APIs)
        for r in by_id.values():
            if r["OPPORTUNITY_ID"] in fresh_ids and r["SOURCE_NAME"] == "Hack Club":
                status = check_url(r["APPLY_URL"])
                quality["links_checked"] += 1
                r["URL_STATUS"] = str(status)
                r["LAST_CHECKED_AT"] = now_iso()
                if status not in (200, 301, 302, 403):  # 403: many sites block bots but are live
                    quality["broken_links"] += 1
                    r["VERIFICATION"] = "unverified"

    records = sorted(by_id.values(), key=lambda r: (r.get("DEADLINE") or "9999", r["TITLE"]))
    report["quality"] = quality
    report["totals"] = {
        "records": len(records),
        "open": sum(1 for r in records if r.get("DEADLINE", "") >= t),
        "by_category": {c: sum(1 for r in records if r["CATEGORY"] == c) for c in sorted({r["CATEGORY"] for r in records})},
        "by_verification": {v: sum(1 for r in records if r["VERIFICATION"] == v)
                            for v in sorted({r["VERIFICATION"] for r in records})},
    }
    return records, report


COLUMNS = ["OPPORTUNITY_ID", "TITLE", "ORGANIZATION", "CATEGORY", "DESCRIPTION", "LOCATION", "MODE", "DEADLINE",
           "START_DATE", "STIPEND", "REQUIRED_SKILLS", "TAGS", "ELIGIBLE_EDUCATION", "MIN_CGPA", "MIN_GRAD_YEAR",
           "MAX_GRAD_YEAR", "APPLY_URL", "IS_DEMO_DATA", "SOURCE_NAME", "SOURCE_URL", "COLLECTED_AT", "LAST_CHECKED_AT",
           "VERIFICATION", "ELIGIBILITY_TEXT", "DOCUMENTS", "THEMES", "TEAM_SIZE", "URL_STATUS"]


def _lit(v) -> str:
    if v is None or v == "":
        return "NULL"
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''") + "'"


def to_sql(records: list[dict]) -> str:
    cols = ", ".join(COLUMNS)
    sets = ", ".join(f"t.{c} = s.{c}" for c in COLUMNS if c not in ("OPPORTUNITY_ID", "COLLECTED_AT"))
    chunks = ["-- GENERATED by collectors/run.py - real listings from public sources (see SOURCE_NAME/SOURCE_URL).\n"]
    for i in range(0, len(records), 150):
        vals = ",\n".join("(" + ", ".join(_lit(r.get(c)) for c in COLUMNS) + ")" for r in records[i:i + 150])
        chunks.append(
            f"MERGE INTO PATHBRIDGE_DB.APP.OPPORTUNITIES t USING (SELECT * FROM VALUES\n{vals}\n) s({cols})\n"
            f"ON t.OPPORTUNITY_ID = s.OPPORTUNITY_ID\nWHEN MATCHED THEN UPDATE SET {sets}\n"
            f"WHEN NOT MATCHED THEN INSERT ({cols}) VALUES ({', '.join('s.' + c for c in COLUMNS)});\n"
        )
    return "\n".join(chunks)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-links", action="store_true")
    args = ap.parse_args()
    records, report = collect(check_links=not args.no_links)
    SNAPSHOT.parent.mkdir(exist_ok=True)
    SNAPSHOT.write_text(json.dumps(records, indent=1, ensure_ascii=False), encoding="utf-8")
    REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    SQL_OUT.write_text(to_sql(records), encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("sources", "quality", "totals")}, indent=2))


if __name__ == "__main__":
    main()
