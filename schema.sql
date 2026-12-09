-- D1 schema. Apply: npx wrangler d1 execute sb-leads --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS leads (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  name        TEXT    NOT NULL,
  phone       TEXT    NOT NULL,
  email       TEXT,
  business    TEXT,
  city        TEXT,
  type        TEXT    NOT NULL,
  plan        TEXT    NOT NULL DEFAULT 'not-sure' CHECK (plan IN ('not-sure', 'build', 'managed')),
  message     TEXT,
  page        TEXT,
  ip_hash     TEXT    NOT NULL,
  country     TEXT,
  user_agent  TEXT,
  status      TEXT    NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'won', 'lost'))
);
CREATE INDEX IF NOT EXISTS idx_leads_ip_time ON leads (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_created ON leads (created_at);
