-- GRAMMIND schema. Idempotent: safe to run on every startup.

CREATE TABLE IF NOT EXISTS investors (
    owner    VARCHAR(64) PRIMARY KEY,
    name     VARCHAR(80)  NOT NULL,
    budget   NUMERIC(14,2) NOT NULL CHECK (budget >= 0),
    risk     VARCHAR(20)  NOT NULL,
    updated  BIGINT       NOT NULL
);

CREATE TABLE IF NOT EXISTS listings (
    id                 VARCHAR(40) PRIMARY KEY,
    owner              VARCHAR(64) NOT NULL UNIQUE,
    demo               BOOLEAN     NOT NULL DEFAULT FALSE,
    business_type      VARCHAR(200) NOT NULL,
    state              VARCHAR(60),
    district           VARCHAR(60),
    village            VARCHAR(80),
    dscr               NUMERIC(8,2),
    monthly_surplus    NUMERIC(14,2),
    funding_required   NUMERIC(14,2) NOT NULL CHECK (funding_required >= 0),
    owner_contribution NUMERIC(14,2),
    break_even         NUMERIC(10,2),
    risk_level         VARCHAR(20),
    decision_key       VARCHAR(20),
    udyam              VARCHAR(40),
    updated            BIGINT      NOT NULL
);

CREATE TABLE IF NOT EXISTS interests (
    id               BIGSERIAL PRIMARY KEY,
    ts               BIGINT        NOT NULL,
    listing_id       VARCHAR(40)   NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    supporter_owner  VARCHAR(64)   NOT NULL,
    business         VARCHAR(200),
    supporter        VARCHAR(80)   NOT NULL,
    amount           NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    preference       VARCHAR(40)   NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_interests_listing ON interests(listing_id);

-- Census of India 2011 Primary Census Abstract (village / town level), loaded from CSV files
CREATE TABLE IF NOT EXISTS census_places (
    id          BIGSERIAL PRIMARY KEY,
    state       VARCHAR(80),
    district    VARCHAR(120),
    name        VARCHAR(200) NOT NULL,
    level       VARCHAR(10)  NOT NULL,
    population  BIGINT       NOT NULL CHECK (population >= 0),
    source_file VARCHAR(200)
);
CREATE INDEX IF NOT EXISTS idx_census_name ON census_places (lower(name));
CREATE INDEX IF NOT EXISTS idx_census_district ON census_places (lower(district));

CREATE TABLE IF NOT EXISTS census_files (
    file_name   VARCHAR(200) PRIMARY KEY,
    row_count   INT NOT NULL,
    imported_at BIGINT NOT NULL
);

-- Chat questions the assistant could not answer, waiting for a person to reply
CREATE TABLE IF NOT EXISTS chat_questions (
    id          BIGSERIAL PRIMARY KEY,
    client_id   VARCHAR(64)  NOT NULL,
    name        VARCHAR(80),
    question    VARCHAR(1000) NOT NULL,
    context     VARCHAR(2000),
    answer      VARCHAR(2000),
    status      VARCHAR(12)  NOT NULL DEFAULT 'PENDING',
    asked_at    BIGINT       NOT NULL,
    answered_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_chat_client ON chat_questions(client_id);
CREATE INDEX IF NOT EXISTS idx_chat_status ON chat_questions(status);

-- ===== v2: moderation, interest workflow, schemes, shortlist, presets =====
ALTER TABLE listings ADD COLUMN IF NOT EXISTS status VARCHAR(12) NOT NULL DEFAULT 'APPROVED';
ALTER TABLE listings ADD COLUMN IF NOT EXISTS review_note VARCHAR(300);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);

ALTER TABLE interests ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'NEW';
ALTER TABLE interests ADD COLUMN IF NOT EXISTS status_updated BIGINT;
ALTER TABLE interests ADD COLUMN IF NOT EXISTS note VARCHAR(300);
CREATE INDEX IF NOT EXISTS idx_interests_supporter ON interests(supporter_owner);

CREATE TABLE IF NOT EXISTS schemes (
    id            VARCHAR(40) PRIMARY KEY,
    name          VARCHAR(160) NOT NULL,
    agency        VARCHAR(160),
    kind          VARCHAR(20)  NOT NULL DEFAULT 'SUBSIDY',
    summary       VARCHAR(600) NOT NULL,
    eligibility   VARCHAR(800),
    sectors       VARCHAR(200) NOT NULL DEFAULT 'any',
    states        VARCHAR(400) NOT NULL DEFAULT 'ALL',
    categories    VARCHAR(200) NOT NULL DEFAULT 'ALL',
    min_turnover  NUMERIC(16,2),
    max_turnover  NUMERIC(16,2),
    min_funding   NUMERIC(16,2),
    max_funding   NUMERIC(16,2),
    benefit       VARCHAR(200),
    url           VARCHAR(300),
    status        VARCHAR(12)  NOT NULL DEFAULT 'APPROVED',
    review_note   VARCHAR(300),
    submitted_by  VARCHAR(64),
    created       BIGINT       NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_schemes_status ON schemes(status);

CREATE TABLE IF NOT EXISTS notifications (
    id         BIGSERIAL PRIMARY KEY,
    recipient  VARCHAR(64)  NOT NULL,
    ts         BIGINT       NOT NULL,
    message    VARCHAR(400) NOT NULL,
    link       VARCHAR(100),
    is_read    BOOLEAN      NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_notif_recipient ON notifications(recipient, is_read);

CREATE TABLE IF NOT EXISTS shortlist (
    owner     VARCHAR(64) NOT NULL,
    item_type VARCHAR(10) NOT NULL,
    item_id   VARCHAR(40) NOT NULL,
    ts        BIGINT      NOT NULL,
    PRIMARY KEY (owner, item_type, item_id)
);

CREATE TABLE IF NOT EXISTS export_presets (
    id      BIGSERIAL PRIMARY KEY,
    owner   VARCHAR(64)  NOT NULL,
    name    VARCHAR(60)  NOT NULL,
    report  VARCHAR(20)  NOT NULL,
    format  VARCHAR(8)   NOT NULL,
    filters VARCHAR(2000) NOT NULL,
    created BIGINT       NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_presets_owner ON export_presets(owner);

-- PIN directory answers (India Post), cached so lookups are instant and survive an outage
CREATE TABLE IF NOT EXISTS pin_cache (key TEXT PRIMARY KEY, body TEXT NOT NULL, fetched BIGINT NOT NULL);

-- the full India Post directory, imported from the CSV in pincode-data/
CREATE TABLE IF NOT EXISTS pin_offices (id BIGSERIAL PRIMARY KEY, pin VARCHAR(6) NOT NULL, name TEXT NOT NULL, name_norm TEXT NOT NULL,
    branch_type TEXT, delivery TEXT, block TEXT, district TEXT, state TEXT, state_norm TEXT);
CREATE INDEX IF NOT EXISTS idx_pin_offices_pin ON pin_offices(pin);
CREATE INDEX IF NOT EXISTS idx_pin_offices_name ON pin_offices(name_norm text_pattern_ops);
CREATE TABLE IF NOT EXISTS pin_files (file_name TEXT PRIMARY KEY, size BIGINT NOT NULL, row_count INT NOT NULL, imported_at BIGINT NOT NULL);

-- scheme source watch: last check of each official page, and alerts for admins to review
CREATE TABLE IF NOT EXISTS source_watch (scheme_id VARCHAR(40) PRIMARY KEY, url TEXT, hash TEXT, status INT, checked BIGINT, changed BIGINT);
CREATE TABLE IF NOT EXISTS watch_alerts (id BIGSERIAL PRIMARY KEY, scheme_id VARCHAR(40), scheme_name TEXT, url TEXT, reason TEXT, created BIGINT, resolved BOOLEAN NOT NULL DEFAULT FALSE);
-- the address a page finally lands on after redirects, so a moved official URL is noticed
ALTER TABLE source_watch ADD COLUMN IF NOT EXISTS final_url TEXT;

-- audit trail: approvals, interest status moves and exports (who acted, when, and what changed)
CREATE TABLE IF NOT EXISTS audit_log (
    id        BIGSERIAL PRIMARY KEY,
    ts        BIGINT       NOT NULL,
    actor     VARCHAR(80)  NOT NULL,
    action    VARCHAR(40)  NOT NULL,
    entity    VARCHAR(20)  NOT NULL,
    entity_id VARCHAR(60)  NOT NULL,
    detail    TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_log(ts);

-- account recovery: only a hash of the code is kept
CREATE TABLE IF NOT EXISTS recovery_codes (client_id VARCHAR(64) PRIMARY KEY, code_hash VARCHAR(64) NOT NULL UNIQUE, created BIGINT NOT NULL);
-- opt-in WhatsApp / SMS alerts
CREATE TABLE IF NOT EXISTS alert_prefs (client_id VARCHAR(64) PRIMARY KEY, channel VARCHAR(10) NOT NULL, phone VARCHAR(16) NOT NULL, consent_at BIGINT NOT NULL);
-- "Verified Business" badge, granted by a moderator after checking the Udyam registration
ALTER TABLE listings ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS verified_note VARCHAR(300);
ALTER TABLE listings ADD COLUMN IF NOT EXISTS verified_at BIGINT;

-- weekly copies of listings and offers, kept for moderators
CREATE TABLE IF NOT EXISTS record_copies (
    id             BIGSERIAL PRIMARY KEY,
    taken_at       BIGINT      NOT NULL,
    source         VARCHAR(10) NOT NULL,
    listing_count  INT         NOT NULL,
    interest_count INT         NOT NULL,
    listings       TEXT        NOT NULL,
    interests      TEXT        NOT NULL
);

-- personal team console accounts; only a salted password hash is kept
CREATE TABLE IF NOT EXISTS team_users (
    username      VARCHAR(30)  PRIMARY KEY,
    password_hash VARCHAR(64)  NOT NULL,
    salt          VARCHAR(32)  NOT NULL,
    role          VARCHAR(10)  NOT NULL,
    created       BIGINT       NOT NULL
);

-- what visitors entered and tried on the analysis page, and errors they hit (kept 90 days)
CREATE TABLE IF NOT EXISTS activity_log (
    id          BIGSERIAL PRIMARY KEY,
    ts          BIGINT       NOT NULL,
    visitor     VARCHAR(16)  NOT NULL,
    kind        VARCHAR(10)  NOT NULL,
    title       VARCHAR(200) NOT NULL,
    person_name VARCHAR(80)  NOT NULL,
    business    VARCHAR(100) NOT NULL,
    place       VARCHAR(150) NOT NULL,
    data        TEXT         NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_visitor ON activity_log(visitor, id);

-- where an activity record came from: IP address and its approximate place (cached per IP for 30 days)
ALTER TABLE activity_log ADD COLUMN IF NOT EXISTS ip VARCHAR(45) NOT NULL DEFAULT '';
ALTER TABLE activity_log ADD COLUMN IF NOT EXISTS location VARCHAR(120);
CREATE INDEX IF NOT EXISTS idx_activity_ip ON activity_log(ip);
CREATE TABLE IF NOT EXISTS ip_places (ip VARCHAR(45) PRIMARY KEY, location VARCHAR(120) NOT NULL, fetched BIGINT NOT NULL);

-- team console sign-ins, so a restart does not sign people out; only a hash of each token is kept
CREATE TABLE IF NOT EXISTS team_sessions (token_hash VARCHAR(64) PRIMARY KEY, username VARCHAR(30) NOT NULL, role VARCHAR(10) NOT NULL, expires BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_team_sessions_user ON team_sessions(username);
