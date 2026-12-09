-- Applied once to databases created before Dec 2026 (new databases get this from schema.sql).
ALTER TABLE leads ADD COLUMN mail_error TEXT CHECK (mail_error IS NULL OR length(mail_error) <= 500);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT    PRIMARY KEY CHECK (length(token_hash) = 64),
  user_id    INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT    NOT NULL,
  used_at    TEXT,
  ip_hash    TEXT    NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS idx_resets_user ON password_resets (user_id, created_at);
