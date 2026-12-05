# Operations guide

How to configure, run and look after a GRAMMIND installation.

## Configuration

All settings come from environment variables (locally from `.env`, see `.env.example`).

| Variable | Required | Purpose |
|---|---|---|
| `DB_PASSWORD` | yes | PostgreSQL password. `DB_URL`, or `DB_HOST` / `DB_PORT` / `DB_NAME` / `DB_USER`, override the defaults |
| `ADMIN_KEY` | yes | Password of the built-in **limited-access** team account (`ADMIN_USER`, default `admin`) |
| `MODERATOR_KEY` | yes | Password of the built-in **full-access** team account (`MODERATOR_USER`, default `moderator`) |
| `ANTHROPIC_API_KEY` | no | Turns on Gigi AI |
| `GIGI_MODEL`, `GIGI_EFFORT`, `GIGI_PER_HOUR` | no | Gigi AI model (default `claude-opus-5-5`), effort (`low`), questions per visitor per hour (40) |
| `ALERT_WEBHOOK_URL`, `ALERT_WEBHOOK_TOKEN` | no | WhatsApp / SMS provider webhook; receives `{channel, phone, message}` |
| `WATCH_CRON` | no | Scheme source watch schedule (default Monday 03:00) |
| `CORS_ORIGIN` | no | Allowed browser origin in development (default `http://localhost:4200`) |
| `PORT` | no | HTTP port (default 8080) |

The backend refuses to start without `DB_PASSWORD`, `ADMIN_KEY` and `MODERATOR_KEY`.

## How the pieces connect

```
Browser :4200 (Angular)  --/api/*-->  dev-server proxy  -->  Spring Boot :8080  -->  PostgreSQL :5432
```

In production the Angular build is served by Spring Boot itself, so there is no proxy and no CORS.
The browser identifies itself with a random `X-Client-Id` header kept in local storage; there are no visitor accounts.

## Team console

Open `/admin.html` and sign in. The two built-in accounts come from `.env`; full-access members add personal accounts
in the **Team** tab. New or edited listings and suggested schemes wait for approval before they are public.
Only full-access members can export personal data (users, chats), delete schemes, or see visitor activity.

## Data and exports

All data is in the PostgreSQL database `grammind`. Exports (CSV, Excel, PDF) are downloaded from the team console,
or by scripts that send a key in the `X-Admin-Key` header. Keys are never accepted in the URL, because URLs end up
in browser history and logs. Every export is recorded in the audit trail. Exports can contain personal details:
do not share them or the keys.

The audit trail (`audit_log`) records approvals, interest status changes and exports with time (India time), who
acted and what changed. Download it from the console or `/api/admin/audit/export.csv`.

## Gigi chat assistant

Gigi answers common questions instantly (EMI, repayment, schemes, DSCR, Udyam, licences, SWAYAM courses, page
navigation). After 10 messages, or when someone asks for a person, questions are saved in `chat_questions` and
appear in the team inbox; the reply reaches the visitor within about 20 seconds.

With `ANTHROPIC_API_KEY` set, Gigi uses Claude with GRAMMIND's own tools (scheme matcher, Census regions, listings,
calculators) and states only what those return, with numbered sources. Visitors' questions are then sent to
Anthropic; the key stays on the server.

## Census and PIN code data

- `backend/census-data/` holds Census 2011 Table A-1 (640 districts, 5,988 sub-districts). Village/town-wise
  Primary Census Abstract CSVs added here are imported at startup, once per file
  (columns: Level, Name, TOT_P).
- `backend/pincode-data/` takes the India Post "All India Pincode Directory" CSV from data.gov.in.
  Without it, PIN lookups go to the online directory and are cached in `pin_cache`.

## Scheme source watch

Once a week the backend reads the official page behind each approved scheme. The first check records a baseline;
afterwards an alert is raised when the content changes (dates and "last updated" lines are ignored), when the site
starts blocking the check, or when the link redirects elsewhere. Nothing is edited automatically.
"Check all pages now" in the console runs it on demand.

## Visitor activity

The console's **Visitor activity** tab (full access) shows what was entered on the business check, actions, results
and errors, with the IP address and an approximate place (looked up once per IP with ip-api.com and cached 30 days).
Records are kept 90 days and can be erased per visitor. The analysis page tells visitors this is saved.

## Rate limits and proxies

Per visitor, per minute: sign-in 20, team console 120, exports 20, Gigi 30, shops 30, activity 120, account 15,
PDF reports 10. Over the limit the API answers `429` with a message to wait a minute.

Behind a proxy (Render, nginx) the visitor's address is read from `X-Forwarded-For`, trusted only when the request
comes from this machine or a private network.

## Deploying to Render

1. Sign in at render.com with GitHub.
2. **New → Blueprint**, pick this repository, press **Apply**.
3. Fill in `ADMIN_KEY` and `MODERATOR_KEY` (`ANTHROPIC_API_KEY` is optional).
4. The first build takes about 10 minutes. The site is then at `https://<service-name>.onrender.com`.

Free plan limits: the site sleeps after 15 idle minutes (the next visit waits about a minute), and the free
database expires after 30 days unless upgraded.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `password authentication failed` | `DB_PASSWORD` in `.env` differs from your PostgreSQL password |
| `database "grammind" does not exist` | Run `CREATE DATABASE grammind;` in `psql` |
| Port 5432 busy | Stop the other PostgreSQL container, or point `DB_PORT` at your local server |
| `'mvn' is not recognized` | Install Maven and add its `bin` folder to `PATH` |
| Pages say the server is not answering | The backend is not running on :8080 — run `scripts/start-backend.ps1` |
