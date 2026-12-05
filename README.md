# GRAMMIND

**Rural business advisory and funding marketplace.** GRAMMIND helps a village entrepreneur find out, in about
five minutes, whether a business can repay a loan and which government schemes it qualifies for — and connects
approved businesses with people who want to fund them.

[![CI](https://github.com/rithvik145/grammind/actions/workflows/ci.yml/badge.svg)](https://github.com/rithvik145/grammind/actions/workflows/ci.yml)

| | |
|---|---|
| **Frontend** | Angular 19 (standalone components, signals) |
| **Backend** | Java 21 · Spring Boot 3.3 · Spring Data JPA |
| **Database** | PostgreSQL 16 |
| **Deploy** | One Docker image (Angular served by Spring Boot) · Render blueprint |

## What it does

- **Business check** — a guided plan (location, capital, daily sales and costs) that ends in a clear go / change / stop
  decision with DSCR, break-even and a stress test, and a printable Business Passport.
- **Scheme matcher** — checks each scheme's published rules (sector, state, turnover, funding, category) and explains
  why it fits or not. Schemes link to their official pages, which are re-checked weekly for changes.
- **Regions** — Census 2011 population for every state, district and sub-district, with an opportunity scorecard.
- **Marketplace** — moderated listings, shortlist, side-by-side comparison, and an interest tracker
  (New → Under Review → Matched → Closed) with notifications.
- **Gigi** — a chat assistant that answers from GRAMMIND's own data with citations, optionally powered by Claude,
  and hands over to a person in the team inbox.
- **Built for rural connections** — low-data mode, offline copies of recent lists, 11 Indian languages.

## Quick start

Prerequisites: Java 21, Maven, Node 20+, and PostgreSQL 16 (or Docker).

```powershell
# 1. Secrets: copy the template and fill in DB_PASSWORD, ADMIN_KEY and MODERATOR_KEY
Copy-Item .env.example .env

# 2. Database (or create a "grammind" database in your own PostgreSQL)
docker compose up -d db

# 3. Backend and frontend in two windows, then open http://localhost:4200
./scripts/start-grammind.ps1
```

Tables and sample listings are created on first start. Health check: http://localhost:8080/api/health.

To run the parts by hand:

```powershell
./scripts/start-backend.ps1                     # http://localhost:8080
cd frontend; npm install; npm start             # http://localhost:4200, proxies /api to :8080
```

## Project layout

```
backend/                     Spring Boot API
  src/main/java/com/grammind/
    config/                  CORS, per-visitor rate limits
    domain/, repo/           JPA entities and repositories
    service/                 business rules: schemes, regions, market, auth, AI, reports
    web/                     REST controllers and error handling
  src/main/resources/        application.properties, schema.sql, data.sql (seed)
  census-data/, pincode-data/  data files imported at startup
frontend/                    Angular site
  src/app/                   shell, pages, shared components and services
  public/classic/            business check, passport and home pages (index.html, css/, js/)
  public/admin.html          team console
scripts/                     Windows start scripts
docs/                        operations guide
Dockerfile, render.yaml      production image and Render blueprint
```

## Testing

```powershell
cd backend;  mvn verify      # unit tests and package
cd frontend; npx ng build    # type-checks and builds the site
```

CI runs both on every push and pull request.

## Deploying

The `Dockerfile` builds the Angular site into the Spring Boot jar, so the whole product is one address.
On Render: **New → Blueprint**, pick this repository, set `ADMIN_KEY` and `MODERATOR_KEY`, and apply.
See [docs/operations.md](docs/operations.md#deploying-to-render) for details and free-plan limits.

The website is also published to **GitHub Pages** at https://rithvik145.github.io/grammind/ by
`.github/workflows/pages.yml` on every push to `main`. Pages only hosts files, so that copy calls the API on Render
(set by `API_BASE` in the workflow); the backend allows that origin in `grammind.cors-origin`.

## Security

- No secrets in the code: they come from `.env` locally and from the host's environment in production.
- Team sign-in uses salted PBKDF2 password hashes and 8-hour session tokens; keys are never accepted in URLs.
- Per-visitor rate limits on sign-in, exports, Gigi and other sensitive endpoints, correct behind a proxy.
- Every approval, status change and export is written to an audit trail.

More in [docs/operations.md](docs/operations.md): team console, data exports, Gigi AI, PIN codes, Census data,
scheme source watch, visitor activity, and troubleshooting.
