# GRAMMIND — Rural Business Advisory & Funding Marketplace

Same structure as DropVault: **Angular 19 frontend + Spring Boot 3.3 backend + PostgreSQL 16**.

**Stack:** Java 21 · Spring Boot 3.3 · Spring Data JPA · PostgreSQL · Maven · REST · Angular 19

## Run it (Windows Command Prompt)

```bat
:: 1. Database  (Docker)
docker compose up -d db

:: 2. Backend  (http://localhost:8080)
cd backend
mvn spring-boot:run

:: 3. Frontend (http://localhost:4200)  -- open a NEW Command Prompt
cd frontend
npm install
npm start
```

**No Docker?** Use your local PostgreSQL and just create the database:

```bat
psql -U postgres
CREATE DATABASE grammind;
\q
```

**Secrets come from a local `.env` file, never from the code.** Copy `.env.example` to `.env`
(in the project folder) and fill in `DB_PASSWORD`, `ADMIN_KEY` and `MODERATOR_KEY`. `.env` is git-ignored.
Start the backend with `start-backend.ps1` (it loads `.env` first). The app refuses to start if these are missing.
Tables and sample listings are created automatically on startup.

Quick check: http://localhost:8080/api/health  ->  `{"ok":true}`

## How frontend and backend connect

```
Browser :4200 (Angular)  --/api/*-->  ng serve proxy (proxy.conf.json)  -->  Spring Boot :8080  -->  PostgreSQL :5432
```
The Angular app hosts the GRAMMIND page (`frontend/public/prototype/index.html`), which calls
`/api/...`. The dev-server proxy forwards those to the backend, and the backend also allows
CORS from `http://localhost:4200` (`grammind.cors-origin`).

## Verify data is saved
```bat
psql -U postgres -d grammind
SELECT * FROM listings;
SELECT * FROM investors;
SELECT * FROM interests;
```

## REST API  (header `X-Client-Id` identifies the browser)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/bootstrap` | My investor profile, my listing, marketplace listings, interest on my listing |
| PUT | `/api/investor` | Save investor preferences `{name,budget,risk}` |
| PUT | `/api/listing` | Publish / update my business listing |
| DELETE | `/api/listing` | Withdraw my listing |
| POST | `/api/interests` | Express interest `{listingId,supporter,amount,preference}` |

## Structure
```
backend/   Spring Boot (config, domain, repo, service, web) + schema.sql / data.sql
frontend/  Angular standalone app hosting the GRAMMIND page + proxy.conf.json
docker-compose.yml   PostgreSQL
```

## Troubleshooting
- `password authentication failed` -> password in application.properties differs from your PostgreSQL
- `database "grammind" does not exist` -> run `CREATE DATABASE grammind;`
- Port 5432 busy (DropVault DB running) -> `docker compose stop` that one, or use your local Postgres
- `'mvn' is not recognized` -> install Maven and add `bin` to PATH
- Page loads but data isn't saved -> backend not running on :8080

## Population from Census 2011 (village / town)
Choosing a village or town fills **Population** from the Census of India 2011 Primary Census Abstract.
1. Download your district's "Village/Town-wise Primary Census Abstract, 2011" as CSV from
   data.gov.in or censusindia.gov.in (see backend/census-data/README.txt).
2. Put the CSV file(s) in `backend/census-data/` and restart the backend (`mvn spring-boot:run`).
   Files are imported automatically, once each (log: "Imported N villages/towns").
3. In the page, click the Village / Town box: the list now shows real places with their population.
Check: http://localhost:8080/api/census/stats   and   /api/census/search?district=Thane&q=
Without data files the page falls back to district / state population as before.

### Included census data
`backend/census-data/A-1_districts_subdistricts_census2011.csv` — official Census 2011 Table A-1
(640 districts, 5,988 sub-districts; district totals add up to India's 1,210,854,977).
Choosing a district sets its population; the Village/Town box lists the district's sub-districts
(tehsils/taluks/mandals) with population. Village-level files can be added the same way.


## Where is the data saved, and how do I get it in Excel?

All data is in PostgreSQL, database `grammind`: `investors` (name, budget, risk), `listings` (business, location, finances), `interests` (supporter offers).

- **pgAdmin 4:** Databases > grammind > Schemas > public > Tables > right-click a table > View/Edit Data > All Rows. The toolbar's Download button saves a CSV.
- **One-click Excel export** (backend running): open in your browser
  - Exports are downloads from the team console (signed in with a team key), or scripts send the key in the
    `X-Admin-Key` header. Keys are never accepted in the URL, because URLs end up in browser history and logs.
  - Users and chats exports need the **moderator (full access)** key. Every export is written to the audit trail.

  Do not share the keys: these files hold personal details.


## Gigi chat assistant and the team inbox

- Gigi (the cat button, bottom right) answers common questions instantly: EMI sums, "can my business repay", schemes, DSCR and other terms, Udyam, licences, SWAYAM courses, and finding pages.
- Gigi answers up to **10 messages**. After that, or whenever someone taps "Ask a person" / types "talk to a person", messages are saved in the `chat_questions` table and wait for a person.
- Reply from the **team inbox**: http://localhost:4200/admin.html (sign in with your team username and password). The reply shows up in that person's chat within about 20 seconds, and Gigi takes over again.
- Excel export of all chats: from the team console, moderator (full access) key only.
- If the backend is offline, questions are kept in the browser and sent once it is back.


## v2 features (Angular pages at http://localhost:4200)
Marketplace (filters, shortlist, compare, offer support) · Schemes (eligibility matcher, suggest a scheme) ·
Regions (state > district > sub-district tile map, charts, opportunity scorecard) · Interests (New / Under Review / Matched / Closed, with notifications) ·
Shortlist + Compare · Ask Gigi (answers with citations, refuses unverified claims) · Reports (CSV / Excel / PDF with saved presets) ·
Classic app (the original page) · Low data switch + offline copies of recent lists.

Team console: http://localhost:4200/admin.html - sign in with a username and password. Two built-in accounts come
from `.env`: `moderator` with `MODERATOR_KEY` (full access) and `admin` with `ADMIN_KEY` (limited access); change the
names with `MODERATOR_USER` / `ADMIN_USER`. Full-access members add and remove personal accounts in the **Team** tab. New or edited listings and suggested schemes
wait for approval before they are public. Only admins can export personal data (users, chats) or delete schemes.

New API groups: `/api/schemes`, `/api/regions`, `/api/market`, `/api/interests/*`, `/api/notifications`, `/api/shortlist`,
`/api/compare`, `/api/chat/ask`, `/api/export/{listings|interests|census}.{csv|xlsx|pdf}`, `/api/presets`, `/api/admin/*`.

## Gigi AI (optional)

Gigi can be powered by Claude so it understands any wording, language and follow-up, and works by itself.
It calls GRAMMIND's own tools (scheme matcher, Census regions, listings, EMI and repayment calculators, page navigation),
states only what those return, and shows numbered source chips. Without a key it keeps using its built-in rules.

- Turn on: set `ANTHROPIC_API_KEY` before starting the backend, e.g. `set ANTHROPIC_API_KEY=sk-ant-...` then `java -jar target/grammind-backend-1.0.0.jar`.
- Optional: `GIGI_MODEL` (default `claude-opus-5-5`; `claude-haiku-5-5` is faster and cheaper), `GIGI_EFFORT` (low, default), `GIGI_PER_HOUR` (questions per visitor per hour, default 40; over that Gigi uses the rules).
- Visitors' questions are sent to Anthropic when it is on. The key stays on the backend only.

## PIN codes

Choosing a village or town fills its real PIN code, and typing a 6-digit PIN fills state, district and village, then refreshes
population, map and results. Data comes from the India Post PIN directory through `GET /api/pincode/{pin}` and
`GET /api/pincode/lookup?village=&district=&state=`; answers are cached in the `pin_cache` table, so repeats are instant and
still work if the directory is unreachable. The first lookup of a new PIN or village needs internet.

## Security

- No passwords or team keys are stored in the code or in docker-compose. Set them in `.env` (see `.env.example`).
- Team sessions use a sign-in token (8 hours). Scripts can send the key in the `X-Admin-Key` header.
- Request limits per internet address, per minute: sign-in 20, team console 120, exports 20, Gigi questions 30.
  Over the limit the app replies `429 Too many requests` and asks the caller to wait a minute.

## Audit trail

Every approval, interest status move, and export is written to the `audit_log` table with the time (India time),
who acted, and what changed. Signed-in team members are recorded by username with their access level;
scripts using a key are recorded as `Team (full access)` or `Team (limited access)`. Listing owners appear as `Listing owner`,
visitors as `Visitor`, and the weekly check as `Source watch (automatic)`.
- Read it in the team console, or download it as a spreadsheet: `/api/admin/audit/export.csv`.

## Scheme source watch

Once a week (Monday 03:00, set with `WATCH_CRON`) the backend reads the official page behind each approved scheme.
The first check records a baseline. Then an alert is raised for an admin to review when:
- the page's content changed (dates, times and "last updated" lines are ignored, so routine noise does not count);
- a page that worked last time is now blocked by the site (reported separately from "no connection");
- the official link now leads to a different address.

Nothing is edited automatically. Open the official page and decide whether the scheme details need updating.
"Check all pages now" in the team console runs it on demand. Some government sites block automated checks or answer
slowly, so they show as blocked or "no connection" until reachable from the server.

## Start everything

Run `start-grammind.ps1` (right-click > Run with PowerShell). It starts the backend and frontend in two minimized
windows and opens the site. Keep both windows open while using it. If pages say the server is not answering,
the backend window has been closed: run the script again.

## Visitor activity

The team console's **Visitor activity** tab (full access only) shows, for each browser, what was entered on the
business analysis page, the actions tried, analysis results and any errors, plus the IP address each record came
from and an approximate place for it (city/district and internet provider, often 10-50 km off). The place is looked up
once per IP with the free service ip-api.com, which receives that IP, and cached for 30 days. Records are kept for
90 days and can be erased per visitor. The analysis page tells visitors that this is saved.
Behind your own web server or proxy, pass the visitor's address in `X-Forwarded-For` from the same machine;
a forwarded address is only trusted when the request comes from this computer or the local network.

## Put it online (Render)

The repository has a `Dockerfile` (builds the Angular pages and serves them from the Spring Boot backend, so the
whole site is one address) and a `render.yaml` blueprint (the website plus a PostgreSQL database).

1. Sign in at https://render.com with GitHub.
2. **New > Blueprint**, pick this repository, and press **Apply**.
3. Fill in `ADMIN_KEY` and `MODERATOR_KEY` (the team console passwords). `ANTHROPIC_API_KEY` is optional.
4. The first build takes about 10 minutes. The site is then at `https://<service-name>.onrender.com`,
   and the team console at `/admin.html`.

Free plan limits: the site sleeps after 15 minutes without visitors (the next visit waits about a minute),
and the free database expires after 30 days unless upgraded.
