-- Privacy-friendly first-party analytics. No cookies, no IP stored.
-- visitor = first 16 hex of SHA-256(salt + IST day + IP + user agent): it changes every day,
-- so a person can be counted per day but never followed across days.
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
