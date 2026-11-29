# PathBridge

**Every opportunity. One intelligent path.**

PathBridge is an AI-powered student opportunity platform built with **Streamlit**, **Snowflake**, **Snowpark** and **Snowflake Cortex AI**. It brings seven opportunity types into one place, matches them to each student's profile, checks eligibility, and offers a grounded AI career assistant.

> **Demonstration data:** all 30 opportunities are fictional records created for the hackathon demo. Organizations are invented (suffixed "(Demo)") and links point to `example.com`.

## Features

| Area | What it does |
| --- | --- |
| Landing page | Premium SaaS hero, category explorer, workflow and feature sections |
| Student dashboard | Profile banner, match stats, top recommendations, upcoming deadlines, application progress, saved shortlist |
| Discover | Search + category, skills, mode, eligibility filters, deadline/best-match sorting, detail pages |
| Seven categories | Hackathons, Internships, Jobs, Scholarships, Events, Courses and Certifications, Mentorship Programs |
| Recommendation engine | Explainable weighted scoring: skills (40), interests (25), career goal (15), eligibility (20) |
| Eligibility checker | Education level, CGPA, graduation-year window, deadline (hard) + skills coverage (advisory) |
| AI Career Assistant | Retrieval-grounded Cortex `AI_COMPLETE` (llama3.3-70b); cites record IDs; deterministic fallback; per-session call cap + answer cache |
| Saved / Tracker / Roadmap | Persistent saves, Kanban application pipeline (Planning → Offer), 3-phase career roadmap with skill gaps |
| Profiles | Edit or create student profiles; switch demo students from the sidebar |

## Architecture

```
streamlit_app.py        Entry point + sidebar router (works locally and in Streamlit in Snowflake)
frontend/               state.py (session, caching, actions) + views/ (one module per page)
components/ui.py        Theme CSS and reusable, HTML-escaped UI components
backend/repository.py   SnowflakeStore (Snowpark, bind parameters) | LocalStore (JSON fallback)
ai_engine/              recommender, eligibility, assistant (Cortex + fallback), roadmap
database/               schema.sql, seed_data.py (demo data), generate_seed_sql.py -> seed.sql
config/                 settings.py, .env.example (no secrets)
tests/                  unit tests + Streamlit AppTest end-to-end UI tests
```

Data store selection is automatic: inside Snowflake the active Snowpark session is used; locally the app uses a JSON demo store in `.local_data/` (git-ignored) unless `PATHBRIDGE_SNOWFLAKE_CONNECTION` names a connection in `~/.snowflake/connections.toml`.

### Snowflake objects

`PATHBRIDGE_DB.APP`: `STUDENTS`, `OPPORTUNITIES`, `SAVED_OPPORTUNITIES`, `APPLICATIONS`, `AI_INTERACTIONS`, stage `APP_STAGE`, Streamlit `PATHBRIDGE`.
The app runs with owner's rights as **`PATHBRIDGE_APP_ROLE`** (least privilege: SELECT on opportunities, DML only on student-owned tables, `SNOWFLAKE.CORTEX_USER`).

## Run locally

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run streamlit_app.py
.\.venv\Scripts\python.exe -m pytest -q tests
```

## Deploy to Streamlit in Snowflake

1. Run `database/schema.sql`, then `python -m database.generate_seed_sql` and execute `database/seed.sql`.
2. Upload the app files (keeping folders) to `@PATHBRIDGE_DB.APP.APP_STAGE/app` with `PUT ... AUTO_COMPRESS=FALSE`.
3. As `PATHBRIDGE_APP_ROLE`:
   ```sql
   CREATE OR REPLACE STREAMLIT PATHBRIDGE_DB.APP.PATHBRIDGE
     FROM '@PATHBRIDGE_DB.APP.APP_STAGE/app' MAIN_FILE = 'streamlit_app.py'
     QUERY_WAREHOUSE = COMPUTE_WH TITLE = 'PathBridge';
   ALTER STREAMLIT PATHBRIDGE_DB.APP.PATHBRIDGE ADD LIVE VERSION FROM LAST;
   ```
Dependencies for the warehouse runtime are in `environment.yml` (Streamlit 1.52.2, Snowpark, pandas).

## Security notes

- All SQL uses Snowpark bind parameters; the Cortex model name is allow-list validated.
- User input is length-limited and sanitized; all dynamic HTML is escaped.
- The AI prompt instructs the model to treat the question as data and only cite provided records.
- No credentials in the repo; `.gitignore` excludes `.env`, `secrets.toml`, keys, `connections.toml`, local data.
- Known limitation: in this demo any signed-in Snowflake user of the app can switch between student profiles (no per-user auth mapping).
