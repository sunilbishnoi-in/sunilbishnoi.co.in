-- Full D1 schema. Apply: npm run db:schema (remote) / npm run db:local
-- STRICT tables reject wrong types; every text column has a length cap; enum-like columns only accept known values.
-- Money is stored as integer paise (₹1 = 100) to avoid rounding errors.

-- ---------- Enquiries from the website ----------
CREATE TABLE IF NOT EXISTS leads (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  ref          TEXT    UNIQUE CHECK (ref IS NULL OR ref GLOB 'SB-[0-9][0-9][0-9][0-9]-[0-9]*'),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  name         TEXT    NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  phone        TEXT    NOT NULL CHECK (length(phone) <= 20),
  phone_digits TEXT    NOT NULL CHECK (length(phone_digits) BETWEEN 10 AND 13 AND phone_digits NOT GLOB '*[^0-9]*'),
  email        TEXT    CHECK (email IS NULL OR (length(email) <= 120 AND email LIKE '%_@_%._%')),
  business     TEXT    CHECK (business IS NULL OR length(business) <= 120),
  city         TEXT    CHECK (city IS NULL OR length(city) <= 60),
  need         TEXT    NOT NULL CHECK (need IN ('new','redo','shop','care','system','unsure')),
  plan         TEXT    NOT NULL DEFAULT 'not-sure' CHECK (plan IN ('not-sure','build','managed')),
  message      TEXT    CHECK (message IS NULL OR length(message) <= 2000),
  page         TEXT    NOT NULL DEFAULT '/' CHECK (length(page) <= 120),
  ip_hash      TEXT    NOT NULL CHECK (length(ip_hash) = 64),
  country      TEXT    CHECK (country IS NULL OR length(country) <= 2),
  status       TEXT    NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','quoted','won','lost')),
  mail_status  TEXT    NOT NULL DEFAULT 'pending' CHECK (mail_status IN ('pending','skipped','alert-sent','both-sent','failed')),
  mail_error   TEXT    CHECK (mail_error IS NULL OR length(mail_error) <= 500),
  client_id    INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  terms_version TEXT CHECK (terms_version IS NULL OR length(terms_version) <= 10),
  follow_up_on TEXT CHECK (follow_up_on IS NULL OR follow_up_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
) STRICT;
CREATE INDEX IF NOT EXISTS idx_leads_followup ON leads (status, follow_up_on);
CREATE INDEX IF NOT EXISTS idx_leads_ip_time     ON leads (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_phone_time  ON leads (phone_digits, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_status_time ON leads (status, created_at);

CREATE TABLE IF NOT EXISTS lead_notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id    INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  user_id    INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  body       TEXT    NOT NULL CHECK (length(body) BETWEEN 1 AND 2000)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_notes_lead ON lead_notes (lead_id, created_at);

-- ---------- Clients & billing ----------
CREATE TABLE IF NOT EXISTS clients (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  name              TEXT    NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  business          TEXT    CHECK (business IS NULL OR length(business) <= 120),
  phone             TEXT    CHECK (phone IS NULL OR length(phone) <= 20),
  email             TEXT    CHECK (email IS NULL OR (length(email) <= 120 AND email LIKE '%_@_%._%')),
  city              TEXT    CHECK (city IS NULL OR length(city) <= 60),
  plan              TEXT    NOT NULL CHECK (plan IN ('build','managed')),
  stage             TEXT    NOT NULL DEFAULT 'onboarding' CHECK (stage IN ('onboarding','design','build','live','paused','cancelled')),
  domain            TEXT    CHECK (domain IS NULL OR length(domain) <= 120),
  setup_fee_paise   INTEGER NOT NULL DEFAULT 0 CHECK (setup_fee_paise BETWEEN 0 AND 100000000),
  monthly_fee_paise INTEGER NOT NULL DEFAULT 0 CHECK (monthly_fee_paise BETWEEN 0 AND 10000000),
  billing_day       INTEGER NOT NULL DEFAULT 1 CHECK (billing_day BETWEEN 1 AND 28),
  notes             TEXT    CHECK (notes IS NULL OR length(notes) <= 4000),
  gstin             TEXT    CHECK (gstin IS NULL OR length(gstin) = 15),
  state             TEXT    CHECK (state IS NULL OR length(state) <= 40)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_clients_stage ON clients (stage);

CREATE TABLE IF NOT EXISTS invoices (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  number       TEXT    UNIQUE CHECK (number IS NULL OR number GLOB 'INV-[0-9][0-9][0-9][0-9][0-9][0-9]-[0-9]*'),
  client_id    INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  issue_date   TEXT    NOT NULL CHECK (issue_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  due_date     TEXT    NOT NULL CHECK (due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  period       TEXT    CHECK (period IS NULL OR period GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  description  TEXT    NOT NULL CHECK (length(description) BETWEEN 2 AND 300),
  amount_paise INTEGER NOT NULL CHECK (amount_paise BETWEEN 100 AND 100000000),
  status       TEXT    NOT NULL DEFAULT 'sent' CHECK (status IN ('draft','sent','paid','cancelled')),
  paid_on      TEXT    CHECK (paid_on IS NULL OR paid_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  method       TEXT    CHECK (method IS NULL OR method IN ('upi','bank','cash','card','other')),
  emailed_at   TEXT,
  emailed_to   TEXT    CHECK (emailed_to IS NULL OR length(emailed_to) <= 120),
  items        TEXT    CHECK (items IS NULL OR (json_valid(items) AND length(items) <= 12000)),
  tax_mode     TEXT    NOT NULL DEFAULT 'none' CHECK (tax_mode IN ('none','intra','inter')),
  gst_rate     INTEGER NOT NULL DEFAULT 0 CHECK (gst_rate IN (0,5,12,18,28)),
  subtotal_paise INTEGER CHECK (subtotal_paise IS NULL OR subtotal_paise BETWEEN 0 AND 100000000),
  discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise BETWEEN 0 AND 100000000),
  tax_paise    INTEGER NOT NULL DEFAULT 0 CHECK (tax_paise BETWEEN 0 AND 30000000),
  sac          TEXT    CHECK (sac IS NULL OR sac GLOB '[0-9][0-9][0-9][0-9]*'),
  bill_gstin   TEXT    CHECK (bill_gstin IS NULL OR length(bill_gstin) = 15),
  place_of_supply TEXT CHECK (place_of_supply IS NULL OR length(place_of_supply) <= 40),
  notes        TEXT    CHECK (notes IS NULL OR length(notes) <= 500),
  UNIQUE (client_id, period)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_invoices_status_due ON invoices (status, due_date);
CREATE INDEX IF NOT EXISTS idx_invoices_client     ON invoices (client_id);

-- ---------- Admin access ----------
CREATE TABLE IF NOT EXISTS admin_users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT    NOT NULL UNIQUE CHECK (length(email) <= 120),
  pw_hash       TEXT    NOT NULL CHECK (length(pw_hash) = 64),
  pw_salt       TEXT    NOT NULL CHECK (length(pw_salt) = 32),
  pw_iter       INTEGER NOT NULL CHECK (pw_iter >= 100000),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until  TEXT
) STRICT;

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash   TEXT    PRIMARY KEY CHECK (length(token_hash) = 64),
  user_id      INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  expires_at   TEXT    NOT NULL,
  last_seen_at TEXT    NOT NULL DEFAULT (datetime('now')),
  ip_hash      TEXT    NOT NULL,
  user_agent   TEXT    CHECK (user_agent IS NULL OR length(user_agent) <= 300)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_sessions_user ON admin_sessions (user_id);

-- One-time password reset links (only the SHA-256 of the token is stored; valid 30 minutes, single use)
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT    PRIMARY KEY CHECK (length(token_hash) = 64),
  user_id    INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT    NOT NULL,
  used_at    TEXT,
  ip_hash    TEXT    NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS idx_resets_user ON password_resets (user_id, created_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  ip_hash    TEXT    NOT NULL,
  ok         INTEGER NOT NULL CHECK (ok IN (0,1))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_attempts_ip_time ON login_attempts (ip_hash, created_at);

CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  user_id    INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  action     TEXT    NOT NULL CHECK (length(action) <= 40),
  entity     TEXT    CHECK (entity IS NULL OR length(entity) <= 20),
  entity_id  INTEGER,
  detail     TEXT    CHECK (detail IS NULL OR length(detail) <= 500)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_log (created_at);
CREATE TABLE IF NOT EXISTS pageviews (
  pid        TEXT    PRIMARY KEY CHECK (length(pid) = 16 AND pid NOT GLOB '*[^0-9a-f]*'),
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  last_seen  TEXT    NOT NULL DEFAULT (datetime('now')),
  day        TEXT    NOT NULL CHECK (day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  visitor    TEXT    NOT NULL CHECK (length(visitor) = 16),
  session    TEXT    NOT NULL CHECK (length(session) = 16),
  path       TEXT    NOT NULL CHECK (length(path) <= 120),
  ref        TEXT    CHECK (ref IS NULL OR length(ref) <= 80),
  source     TEXT    CHECK (source IS NULL OR length(source) <= 40),
  country    TEXT    CHECK (country IS NULL OR length(country) <= 2),
  city       TEXT    CHECK (city IS NULL OR length(city) <= 60),
  device     TEXT    NOT NULL CHECK (device IN ('mobile','tablet','desktop')),
  browser    TEXT    NOT NULL CHECK (length(browser) <= 20),
  os         TEXT    NOT NULL CHECK (length(os) <= 20),
  seconds    INTEGER NOT NULL DEFAULT 0 CHECK (seconds BETWEEN 0 AND 7200),
  ipd        TEXT    NOT NULL DEFAULT '' CHECK (length(ipd) <= 16) -- salted daily IP hash, only for the flood limit
) STRICT;
CREATE INDEX IF NOT EXISTS idx_pv_day       ON pageviews (day);
CREATE INDEX IF NOT EXISTS idx_pv_last_seen ON pageviews (last_seen);
CREATE INDEX IF NOT EXISTS idx_pv_visitor   ON pageviews (visitor, day);
CREATE INDEX IF NOT EXISTS idx_pv_ipd       ON pageviews (ipd, day);

-- Clicks that matter: contact buttons and the enquiry form.
CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  day        TEXT    NOT NULL CHECK (day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  visitor    TEXT    NOT NULL CHECK (length(visitor) = 16),
  name       TEXT    NOT NULL CHECK (name IN ('whatsapp','call','email','quote_click','form_start','form_submit')),
  path       TEXT    NOT NULL CHECK (length(path) <= 120)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_events_day ON events (day, name);

-- Sessions: only refresh last_seen_at occasionally (cheaper reads).
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON admin_sessions (expires_at);
CREATE INDEX IF NOT EXISTS idx_leads_created ON leads (created_at);

-- Owner-editable settings (see lib/settings.js)
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 40 AND key NOT GLOB '*[^a-z_]*'),
  value      TEXT NOT NULL CHECK (length(value) <= 500),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;
