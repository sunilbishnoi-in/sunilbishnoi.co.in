-- GST / non-GST invoices with line items, discount and tax. amount_paise stays the grand total,
-- so every report and the dashboard keep working unchanged.
ALTER TABLE invoices ADD COLUMN items TEXT CHECK (items IS NULL OR (json_valid(items) AND length(items) <= 12000));
ALTER TABLE invoices ADD COLUMN tax_mode TEXT NOT NULL DEFAULT 'none' CHECK (tax_mode IN ('none','intra','inter'));
ALTER TABLE invoices ADD COLUMN gst_rate INTEGER NOT NULL DEFAULT 0 CHECK (gst_rate IN (0,5,12,18,28));
ALTER TABLE invoices ADD COLUMN subtotal_paise INTEGER CHECK (subtotal_paise IS NULL OR subtotal_paise BETWEEN 0 AND 100000000);
ALTER TABLE invoices ADD COLUMN discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise BETWEEN 0 AND 100000000);
ALTER TABLE invoices ADD COLUMN tax_paise INTEGER NOT NULL DEFAULT 0 CHECK (tax_paise BETWEEN 0 AND 30000000);
ALTER TABLE invoices ADD COLUMN sac TEXT CHECK (sac IS NULL OR sac GLOB '[0-9][0-9][0-9][0-9]*');
ALTER TABLE invoices ADD COLUMN bill_gstin TEXT CHECK (bill_gstin IS NULL OR length(bill_gstin) = 15);
ALTER TABLE invoices ADD COLUMN place_of_supply TEXT CHECK (place_of_supply IS NULL OR length(place_of_supply) <= 40);
ALTER TABLE invoices ADD COLUMN notes TEXT CHECK (notes IS NULL OR length(notes) <= 500);
-- Client tax details, used to fill GST invoices.
ALTER TABLE clients ADD COLUMN gstin TEXT CHECK (gstin IS NULL OR length(gstin) = 15);
ALTER TABLE clients ADD COLUMN state TEXT CHECK (state IS NULL OR length(state) <= 40);
