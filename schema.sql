-- D1 schema for enquiries. Apply: npm run db:schema
-- STRICT table: SQLite rejects values of the wrong type. Every text column has a length cap,
-- and enum-like columns only accept known values, so bad data can't get in even if the API has a bug.
CREATE TABLE IF NOT EXISTS leads (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  ref          TEXT    UNIQUE CHECK (ref IS NULL OR ref GLOB 'SB-[0-9][0-9][0-9][0-9]-[0-9]*'),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  name         TEXT    NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  phone        TEXT    NOT NULL CHECK (length(phone) <= 20),
  phone_digits TEXT    NOT NULL CHECK (length(phone_digits) BETWEEN 10 AND 13 AND phone_digits NOT GLOB '*[^0-9]*'),
  email        TEXT    CHECK (email IS NULL OR (length(email) <= 120 AND email LIKE '%_@_%._%')),
  business     TEXT    CHECK (business IS NULL OR length(business) <= 120),
  city         TEXT    CHECK (city IS NULL OR length(city) <= 60),
  type         TEXT    NOT NULL CHECK (type IN ('Food stall, cafe or restaurant','Clinic or doctor','Shop or retail','Salon, gym or coaching','Company or manufacturer','Something else')),
  plan         TEXT    NOT NULL DEFAULT 'not-sure' CHECK (plan IN ('not-sure','build','managed')),
  message      TEXT    CHECK (message IS NULL OR length(message) <= 2000),
  page         TEXT    NOT NULL DEFAULT '/' CHECK (length(page) <= 120),
  ip_hash      TEXT    NOT NULL CHECK (length(ip_hash) = 64),
  country      TEXT    CHECK (country IS NULL OR length(country) <= 2),
  status       TEXT    NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','won','lost')),
  mail_status  TEXT    NOT NULL DEFAULT 'pending' CHECK (mail_status IN ('pending','skipped','alert-sent','both-sent','failed'))
) STRICT;

CREATE INDEX IF NOT EXISTS idx_leads_ip_time    ON leads (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_phone_time ON leads (phone_digits, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_status_time ON leads (status, created_at);
