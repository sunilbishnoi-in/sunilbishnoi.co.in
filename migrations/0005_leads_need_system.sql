-- Allow a new enquiry type, 'system' (business software / automation).
-- SQLite can't change a CHECK constraint in place, so the leads table is rebuilt.
-- Dropping leads would cascade-delete lead_notes, so notes are copied aside first and put back.
PRAGMA defer_foreign_keys = true;

CREATE TABLE lead_notes_keep AS SELECT * FROM lead_notes;
CREATE TABLE leads_seq_keep AS SELECT seq FROM sqlite_sequence WHERE name = 'leads';

CREATE TABLE leads_new (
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
  terms_version TEXT CHECK (terms_version IS NULL OR length(terms_version) <= 10)
) STRICT;

INSERT INTO leads_new (id, ref, created_at, updated_at, name, phone, phone_digits, email, business, city, need, plan, message, page, ip_hash, country, status, mail_status, mail_error, client_id, terms_version)
  SELECT id, ref, created_at, updated_at, name, phone, phone_digits, email, business, city, need, plan, message, page, ip_hash, country, status, mail_status, mail_error, client_id, terms_version FROM leads;

DROP TABLE leads;
ALTER TABLE leads_new RENAME TO leads;

DELETE FROM lead_notes;
INSERT INTO lead_notes SELECT * FROM lead_notes_keep;
DROP TABLE lead_notes_keep;

-- Keep new lead numbers counting on from where they were.
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM leads_seq_keep), 0)) WHERE name = 'leads';
DROP TABLE leads_seq_keep;

CREATE INDEX IF NOT EXISTS idx_leads_ip_time     ON leads (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_phone_time  ON leads (phone_digits, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_status_time ON leads (status, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_created     ON leads (created_at);
