# PathBridge

**Discover Opportunities. Unlock Your Potential.**

[![Live](https://img.shields.io/badge/live-pathbridge--blush.vercel.app-2563EB)](https://pathbridge-blush.vercel.app) ![Vercel](https://img.shields.io/badge/deployed%20on-Vercel-000000) ![Snowflake](https://img.shields.io/badge/database-Snowflake-29B5E8) ![Tests](https://img.shields.io/badge/tests-32%20pytest%20%2B%2071%20API%2FE2E-16A34A) [![License: MIT](https://img.shields.io/badge/license-MIT-64748B)](LICENSE)

PathBridge connects students with real opportunities — scholarships, internships, jobs, hackathons, competitions, events, certifications and tech programs — and helps them apply and track every application in one place. Organizations can publish opportunities for review and contact the PathBridge team.

**Live demo:** https://pathbridge-blush.vercel.app · **Repository:** https://github.com/harshal2007-tech/PathBridge

---

## Table of contents

- [The problem](#the-problem)
- [What PathBridge does](#what-pathbridge-does)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Real data, collected responsibly](#real-data-collected-responsibly)
- [Security](#security)
- [Data model](#data-model)
- [API reference](#api-reference)
- [Testing](#testing)
- [Run locally](#run-locally)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Limitations and roadmap](#limitations-and-roadmap)

---

## The problem

Student opportunities are scattered across dozens of portals, social posts and college notice boards. Students miss deadlines, apply to programs they are not eligible for, and lose track of where they applied. Organizations struggle to reach the right students.

## What PathBridge does

| For students | For organizations |
| --- | --- |
| Discover open opportunities from trusted public sources, with search and filters | Register an organization account |
| See an explainable match score and eligibility check for every listing | Submit opportunities with an official application URL |
| Apply on the **official** website — never a copied or fake link | Track review status (`Pending Review` → `Approved` / `Rejected`) |
| Track every application from Saved to Accepted | Contact the PathBridge admin team |

## Features

**Discovery**
- 8 categories: Scholarships, Internships, Jobs, Hackathons, Events, Certifications, Competitions, Tech Opportunities
- Search by title, organization, skill or city; filters for location, eligibility, deadline window and mode; sort by deadline or newest
- Cards show category, organization, deadline, location, prize/stipend and an **Open / Closing Soon / Upcoming** status
- Every listing shows its source and official website; listings without an official link say so instead of inventing one

**Student workspace**
- Personalized dashboard computed from database records: total opportunities, saved, applications submitted, in progress, upcoming deadlines, recommendations, recent listings and activity
- **My Tracker** with seven statuses — Saved, Applied, In Progress, Interview, Accepted, Rejected, Expired — plus dates, notes and the official link
- **Apply honesty:** clicking *Apply now* opens the official site in a new tab; an application is marked *Applied* only after the student confirms
- Profile with photo, PDF resume, education, skills, interests and bio; Settings with preferences, password change and recovery code

**Organization panel**
- Overview, Organization Profile (with logo), Submit Opportunity, My Submissions, Messages / Contact Admin, Settings
- Submissions are stored as `Pending Review` and are **never auto-published**

**Accounts**
- Sign up as *Student* or *Organization*, sign in, sign out, forgot / reset password, persistent sessions, role-protected routes

## Tech stack

| Layer | Technology |
| --- | --- |
| Web frontend | Vanilla JavaScript (ES2022), HTML, CSS — no framework, no build step, zero runtime dependencies |
| Web API | Vercel Serverless Functions (Node.js 22, ESM) |
| Database | Snowflake (`PATHBRIDGE_DB.APP`) via the Snowflake SQL API with key-pair JWT auth |
| Data collection | Python collectors (robots.txt-aware, throttled) |
| Companion app | Streamlit in Snowflake with Snowflake Cortex AI (`AI_COMPLETE`) career assistant |
| Hosting | Vercel (web + API), Snowflake (data + Streamlit) |

## Architecture

```mermaid
flowchart LR
  U[Student / Organization browser] -->|HTTPS, same-origin| W[Vercel static site<br/>index.html · app.js · styles.css]
  W -->|fetch /api/*| F[Vercel Serverless Functions<br/>auth · profile · opportunities · tracker<br/>dashboard · org · contact · files · health]
  F -->|SQL API + key-pair JWT<br/>bind parameters only| S[(Snowflake<br/>PATHBRIDGE_DB.APP)]
  C[Python collectors<br/>Unstop · Devpost · Hack Club] -->|MERGE| S
  ST[Streamlit in Snowflake<br/>+ Cortex AI assistant] --> S
  A[Admin] -->|ADMIN_INBOX view| S
```

- The browser talks only to its own origin. No database credentials ever reach the client.
- Functions run as a dedicated service user `PATHBRIDGE_SVC` with the least-privilege role `PATHBRIDGE_APP_ROLE`.
- Listings are cached per function instance for 10 minutes, so browsing does not hit the database on every request.

## Real data, collected responsibly

| Source | Method | Status |
| --- | --- | --- |
| Unstop | Public API (`/api/public/*`, allowed by robots.txt) | Integrated |
| Devpost | Public hackathon listing API | Integrated |
| Hack Club | Documented public API | Integrated |
| National Scholarship Portal, AICTE, Buddy4Study | No public feed | Official link-out |
| HackLoop, MLH | robots.txt / no public API | Official link-out |

Collectors check robots.txt before every request, throttle per host, store only short excerpts, and always link to the original listing. Each record carries `SOURCE_NAME`, `SOURCE_URL`, `COLLECTED_AT`, `LAST_CHECKED_AT` and a verification flag. Only open, non-demo listings with an `https` application URL are shown on the web platform. **No opportunities are invented.**

## Security

| Control | Implementation |
| --- | --- |
| Passwords | PBKDF2-HMAC-SHA256, 310,000 iterations, random salt, constant-time comparison; same format in Python and Node |
| Sessions | HMAC-signed cookie, `HttpOnly`, `Secure`, `SameSite=Strict`, 8-hour expiry; tampered cookies rejected |
| Role-based access | `user` and `organization` roles enforced server-side on every endpoint (403 on mismatch) and in the UI router |
| Data isolation | Every student/organization query is scoped to the signed-in account ID; ownership checked before updates |
| CSRF | Origin must match host and a custom `X-Requested-With` header is required on all writes |
| Brute force | Per-IP rate limits on login, register, recovery, uploads, contact and submissions; account lockout after 5 failures for 15 minutes |
| Password recovery | One-time recovery code shown once, stored only as a hash, rotated on every reset |
| SQL injection | All statements use Snowflake SQL API bind parameters — no string concatenation of user input |
| XSS | All dynamic content rendered with `textContent`; no `innerHTML`; strict CSP (`default-src 'self'`, no inline scripts or styles) |
| File uploads | Type checked by magic bytes (PNG/JPEG/WebP, PDF), size limits, owner-only access, served with `nosniff` and a sandboxed CSP |
| Links | Only `https://` URLs accepted for official application links and websites |
| Headers | HSTS (preload), `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy` |
| Secrets | Stored as encrypted Vercel environment variables; `.env*`, keys and local data are git-ignored |

## Data model

All tables live in `PATHBRIDGE_DB.APP`. See [`database/schema.sql`](database/schema.sql) and [`database/migrations/002_web_platform.sql`](database/migrations/002_web_platform.sql).

| Table | Purpose |
| --- | --- |
| `STUDENT_ACCOUNTS` | Login, password hash, role (`user` / `organization`), lockout, recovery-code hash |
| `STUDENTS` | Student profile, preferences, resume and photo metadata |
| `ORGANIZATIONS` | Organization profile |
| `OPPORTUNITIES` | Collected listings with source and verification metadata |
| `APPLICATIONS` | **Single tracker record per student and opportunity** (status, saved/applied dates, notes) |
| `ORG_SUBMISSIONS` | Organization submissions (`Pending Review` by default) |
| `CONTACT_MESSAGES` | Contact Us and Contact Admin messages |
| `USER_FILES` | Private uploads (photo, resume, logo) stored in chunks |
| `ADMIN_INBOX` (view) | Messages and submissions for administrator review |

## API reference

All endpoints return `{ ok, data, error }` JSON. Writes require same-origin and `X-Requested-With: PathBridge`.

| Endpoint | Methods | Access | Description |
| --- | --- | --- | --- |
| `/api/health` | GET | Public | Database connectivity and open-listing count |
| `/api/opportunities` | GET | Public | Search, filter, sort, paginate; `?id=` for one listing |
| `/api/auth?action=` | GET, POST | Public / signed in | `me`, `register`, `login`, `logout`, `verify-recovery`, `reset`, `change-password`, `new-recovery-code` |
| `/api/profile` | GET, PUT | Student | Profile; `?section=preferences` for settings |
| `/api/tracker` | GET, POST, PATCH, DELETE | Student | Save, mark applied, update status/notes, remove |
| `/api/dashboard` | GET | Student | Stats, recommendations, eligibility, deadlines, activity |
| `/api/files?kind=` | GET, POST, DELETE | Owner | `avatar`, `resume` (student), `logo` (organization) |
| `/api/org?section=` | GET, POST, PUT | Organization | `overview`, `profile`, `submissions` |
| `/api/contact` | GET, POST | Public / signed in | Send a message; list your own messages |

## Testing

| Suite | Scope | Result |
| --- | --- | --- |
| `tests/` (pytest) | Services, auth, connectors, Streamlit AppTest end-to-end | 32 passing |
| `tests/web/api_integration.mjs` | All API handlers against real Snowflake: RBAC, tracker, uploads, recovery, org flow, validation | 46 checks passing |
| `tests/web/live_e2e.mjs` | Real HTTP against production: CSP, CSRF, auth, tracker sync, persistence, RBAC, org submission | 25 checks passing |

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests
node tests/web/api_integration.mjs "<absolute path to web>"   # needs local Snowflake service key
node tests/web/live_e2e.mjs https://pathbridge-blush.vercel.app
```

## Run locally

**Web platform**

```powershell
cd web
npx vercel dev        # requires the environment variables in .env.example
```

Required environment variables (set as encrypted secrets in Vercel, never committed):
`SNOWFLAKE_ACCOUNT`, `SNOWFLAKE_USER`, `SNOWFLAKE_ROLE`, `SNOWFLAKE_WAREHOUSE`, `SNOWFLAKE_PRIVATE_KEY`, `SESSION_SECRET` (32+ characters).

**Streamlit companion app and collectors**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m collectors.run          # refresh real listings
.\.venv\Scripts\python.exe -m streamlit run streamlit_app.py
```

## Deployment

**Web (Vercel):** project root `web/`; `npx vercel deploy --prod`. Security headers and CSP are defined in [`web/vercel.json`](web/vercel.json).

**Database (Snowflake):** run `database/schema.sql`, then `database/migrations/002_web_platform.sql`, then load `database/seed.sql` and `database/live_seed.sql`.

**Streamlit in Snowflake:** PUT app files to `@PATHBRIDGE_DB.APP.APP_STAGE/app`, then
`CREATE OR REPLACE STREAMLIT PATHBRIDGE_DB.APP.PATHBRIDGE FROM '@PATHBRIDGE_DB.APP.APP_STAGE/app' MAIN_FILE='streamlit_app.py' QUERY_WAREHOUSE=COMPUTE_WH;`

## Project structure

```
web/                    Production web platform (Vercel)
  index.html            App shell, SEO and social metadata
  app.js                Client router, pages, components (textContent rendering only)
  styles.css            Design system (light SaaS theme, responsive)
  api/                  Serverless functions (auth, profile, opportunities, tracker,
                        dashboard, org, contact, files, health)
  api/_lib/             http.js (sessions, CSRF, rate limits, validation), sf.js (Snowflake SQL API)
  vercel.json           Security headers and CSP
  robots.txt, sitemap.xml, llms.txt
collectors/             Robots-aware connectors and refresh pipeline
database/               Schema, migrations, seed data
streamlit_app.py        Streamlit in Snowflake companion app
frontend/, components/  Streamlit views and UI components
backend/                Streamlit repository, auth and services
ai_engine/              Recommender, eligibility, Cortex assistant, roadmap
convex/                 Optional Convex backend (inactive)
tests/                  pytest suites and web API / live E2E suites
```

## Limitations and roadmap

- No email provider yet: password recovery uses a one-time recovery code; deadline alerts appear in the dashboard.
- Organization submissions are reviewed by an admin in Snowflake (`ADMIN_INBOX`); an admin web console is planned.
- Rate limiting is per serverless instance; a shared store (e.g. Redis) would make it global.
- The Cortex AI career assistant is available in the Streamlit app; bringing it to the web platform is planned.
- Data collection is run on demand because Snowflake trial accounts do not allow external network access.

---

Built for PuneHacks by Harshal Karchkhed · Licensed under the [MIT License](LICENSE).
