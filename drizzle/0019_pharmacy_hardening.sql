-- Store an HMAC lookup key for encrypted pharmacy email addresses.
ALTER TABLE pharmacy_accounts ADD COLUMN email_hash TEXT;
CREATE UNIQUE INDEX pharmacy_accounts_email_hash_unique ON pharmacy_accounts(email_hash);

-- Preserve standard medicine identifiers without prescribing a single catalog.
ALTER TABLE pharmacy_stock_lots ADD COLUMN medicine_code_system TEXT;
ALTER TABLE pharmacy_stock_lots ADD COLUMN medicine_code TEXT;
CREATE INDEX pharmacy_stock_lots_code_idx
    ON pharmacy_stock_lots(medicine_code_system, medicine_code, strength, form, expiry_date);

-- Append-only application history for stock edits and sales. No patient data is stored.
CREATE TABLE pharmacy_stock_audit (
    id TEXT PRIMARY KEY NOT NULL,
    pharmacy_id TEXT NOT NULL,
    actor_pharmacy_id TEXT NOT NULL,
    stock_lot_id TEXT,
    action TEXT NOT NULL,
    medicine_name TEXT NOT NULL,
    medicine_code_system TEXT,
    medicine_code TEXT,
    strength TEXT NOT NULL DEFAULT '',
    form TEXT NOT NULL DEFAULT '',
    batch_number TEXT NOT NULL DEFAULT '',
    expiry_date TEXT NOT NULL DEFAULT '',
    quantity_before INTEGER,
    quantity_after INTEGER,
    quantity_delta INTEGER,
    event_at INTEGER
);
CREATE INDEX pharmacy_stock_audit_pharmacy_time_idx
    ON pharmacy_stock_audit(pharmacy_id, event_at);
CREATE INDEX pharmacy_stock_audit_lot_time_idx
    ON pharmacy_stock_audit(stock_lot_id, event_at);
