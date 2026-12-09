-- Owner-editable settings (business details, invoice payment details, live website text and prices, email options).
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 40 AND key NOT GLOB '*[^a-z_]*'),
  value      TEXT NOT NULL CHECK (length(value) <= 500),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;

-- When an invoice was last emailed to the client, and to which address.
ALTER TABLE invoices ADD COLUMN emailed_at TEXT;
ALTER TABLE invoices ADD COLUMN emailed_to TEXT CHECK (emailed_to IS NULL OR length(emailed_to) <= 120);

-- Faster analytics: covering indexes so the per-period counts read only the index, not the table.
CREATE INDEX IF NOT EXISTS idx_pv_day_visitor ON pageviews (day, visitor);
CREATE INDEX IF NOT EXISTS idx_pv_day_session ON pageviews (day, session, seconds);
CREATE INDEX IF NOT EXISTS idx_pv_day_path    ON pageviews (day, path, visitor, seconds);

-- Record which Terms of Service version each enquiry accepted.
ALTER TABLE leads ADD COLUMN terms_version TEXT CHECK (terms_version IS NULL OR length(terms_version) <= 10);
