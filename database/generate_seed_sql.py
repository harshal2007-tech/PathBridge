"""Generate database/seed.sql from seed_data.py (demonstration data only).

Usage: python -m database.generate_seed_sql
"""
from pathlib import Path

from database.seed_data import DEMO_STUDENTS, opportunities

TABLE_PREFIX = "PATHBRIDGE_DB.APP"


def _lit(v):
    if v is None or v == "":
        return "NULL"
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''") + "'"


def _merge(table: str, key: str, rows: list[dict]) -> str:
    cols = list(rows[0].keys())
    values = ",\n".join("(" + ", ".join(_lit(r[c]) for c in cols) + ")" for r in rows)
    src_cols = ", ".join(cols)
    sets = ", ".join(f"t.{c} = s.{c}" for c in cols if c != key)
    ins_vals = ", ".join(f"s.{c}" for c in cols)
    return (
        f"MERGE INTO {TABLE_PREFIX}.{table} t USING (SELECT * FROM VALUES\n{values}\n) s({src_cols})\n"
        f"ON t.{key} = s.{key}\n"
        f"WHEN MATCHED THEN UPDATE SET {sets}\n"
        f"WHEN NOT MATCHED THEN INSERT ({src_cols}) VALUES ({ins_vals});\n"
    )


def build() -> str:
    header = "-- GENERATED FILE: fictional demonstration data for PathBridge. Not real opportunities.\n"
    return header + _merge("OPPORTUNITIES", "OPPORTUNITY_ID", opportunities()) + "\n" + _merge(
        "STUDENTS", "STUDENT_ID", DEMO_STUDENTS
    )


if __name__ == "__main__":
    out = Path(__file__).with_name("seed.sql")
    out.write_text(build(), encoding="utf-8")
    print(f"Wrote {out}")
