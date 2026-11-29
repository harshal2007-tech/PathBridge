# PathBridge

**Discover Opportunities. Unlock Your Potential.**

PathBridge is the bridge between students and opportunities: hackathons, internships, jobs, scholarships, technical events and workshops, competitions, courses, mentorship, interview preparation and career development, all in one place. Matching, eligibility checks and an optional career assistant support discovery; they don't replace it.

Built with **Streamlit + Python**, **Snowflake** (data, Snowpark, Cortex AI). Convex backend code is included but **inactive** until a Convex deployment is linked.

## Real opportunity data

| Source | Method | Status |
| --- | --- | --- |
| Unstop | Public API (`/api/public/*`, allowed by robots.txt) - hackathons, internships, jobs, scholarships, workshops, conferences, competitions | Integrated |
| Devpost | Public hackathon listing API (robots.txt allows) | Integrated |
| Hack Club | Documented public API `hackathons.hackclub.com/api/events/upcoming` | Integrated |
| National Scholarship Portal, AICTE | No public feed; automated clients blocked | Official link-out |
| Buddy4Study | Client-rendered via private APIs | Official link-out |
| HackLoop | robots.txt disallows `/api/` | Official link-out |
| MLH | No public API | Official link-out |

Connectors (`collectors/`) check robots.txt before every request, throttle per host, use only public unauthenticated endpoints, store **short excerpts** (never full copies), and always link to the original listing. Each record carries `SOURCE_NAME`, `SOURCE_URL`, `COLLECTED_AT`, `LAST_CHECKED_AT` and `VERIFICATION` (`source_listed`, `unverified`, `expired`, `demo`).

Refresh: `python -m collectors.run` → dedupes, flags expired/missing/stale/broken links, preserves existing records, writes `data/opportunities_live.json`, `data/collection_report.json` and `database/live_seed.sql` (idempotent MERGE into Snowflake). Snowflake trial accounts don't support external access integrations, so collection runs outside Snowflake and loads by MERGE.

Fictional demo records are clearly labelled **Demo listing** and hidden by default (toggle in Settings).

## Features

Landing page · Dashboard · Explore (search, category/skills/mode/eligibility filters, sorting, pagination) · Hackathons · Internships · Jobs · Scholarships (+ official portals) · Events & Courses · Mentorship · Opportunity details (source, verification, eligibility, official apply link) · Interview Prep · Career Roadmap · Eligibility checker · Career Assistant (Snowflake Cortex, deterministic fallback) · Saved · Application tracker (Interested → Saved → Applied → Interview → Selected / Rejected) · Profile (college, degree, branch, year, skills, interests, goals, completion) · Settings.

## Accounts & security

- **In Streamlit in Snowflake:** students are authenticated by Snowflake SSO; `st.user.user_name` maps to exactly one profile.
- **Standalone:** email + password accounts, PBKDF2-HMAC-SHA256 (310k iterations, random salt), constant-time verification, generic errors, lockout after 5 failures.
- Every query uses bind parameters; every student-scoped read/write is filtered by the signed-in student's ID (no profile switching).
- The app runs as least-privilege `PATHBRIDGE_APP_ROLE`. No credentials in the repo; `.env*`, keys and local data are git-ignored.
- External URLs are restricted to https; all dynamic HTML is escaped; internal errors are logged server-side, never shown.

## Architecture

```
streamlit_app.py        Router, sidebar, auth gate
frontend/               state.py (session, caching, actions) + views/ (landing, dashboard, discover, interview, pages, assistant)
components/ui.py        Design system (dark neon theme) and reusable components
backend/                repository.py (Snowflake / local stores), auth.py, convex_store.py (inactive)
collectors/             http.py (robots, throttling), sources.py (connectors), run.py (refresh + quality + MERGE)
ai_engine/              recommender, eligibility, assistant (Cortex + fallback), roadmap
database/               schema.sql, seed data, generated SQL
convex/                 Convex schema + functions (activate with `npx convex dev`)
tests/                  unit, connector, auth and Streamlit AppTest end-to-end tests
```

## Run locally

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m collectors.run          # refresh real listings
.\.venv\Scripts\python.exe -m streamlit run streamlit_app.py
.\.venv\Scripts\python.exe -m pytest -q tests
```

## Deploy (Streamlit in Snowflake)

1. `database/schema.sql`, then load `database/seed.sql` and `database/live_seed.sql` (PUT + `EXECUTE IMMEDIATE FROM`).
2. PUT app files (keeping folders) to `@PATHBRIDGE_DB.APP.APP_STAGE/app`.
3. As `PATHBRIDGE_APP_ROLE`: `CREATE OR REPLACE STREAMLIT PATHBRIDGE_DB.APP.PATHBRIDGE FROM '@PATHBRIDGE_DB.APP.APP_STAGE/app' MAIN_FILE='streamlit_app.py' QUERY_WAREHOUSE=COMPUTE_WH;` then `ALTER STREAMLIT ... ADD LIVE VERSION FROM LAST;`

## Known limitations

- Collection is triggered manually (or by a local scheduler) because trial accounts block external access from Snowflake.
- Unstop listings are third-party posts; "Listed on Unstop" means the listing exists on the source, not that the organizer was vetted.
- Convex integration is not active until `npx convex login` / `npx convex dev` is completed.
