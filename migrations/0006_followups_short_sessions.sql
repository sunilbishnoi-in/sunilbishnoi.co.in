-- Follow-up date for enquiries (IST calendar date). Empty = reply due the day after the enquiry came in.
ALTER TABLE leads ADD COLUMN follow_up_on TEXT CHECK (follow_up_on IS NULL OR follow_up_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
CREATE INDEX IF NOT EXISTS idx_leads_followup ON leads (status, follow_up_on);
-- Sessions now end after 15 idle minutes: sign everyone out once so no old 12-hour session remains.
DELETE FROM admin_sessions;
-- Reset links are replaced by 7-digit codes in Workers KV.
UPDATE password_resets SET used_at = datetime('now') WHERE used_at IS NULL;
