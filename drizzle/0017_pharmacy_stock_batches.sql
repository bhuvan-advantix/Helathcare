-- Move current pharmacy stock listings into batch-aware inventory rows.
CREATE TABLE IF NOT EXISTS pharmacy_stock_lots (
    id TEXT PRIMARY KEY NOT NULL,
    pharmacy_id TEXT NOT NULL REFERENCES pharmacy_accounts(id) ON DELETE CASCADE,
    medicine_name TEXT NOT NULL,
    strength TEXT NOT NULL DEFAULT '',
    form TEXT NOT NULL DEFAULT '',
    batch_number TEXT NOT NULL,
    expiry_date TEXT NOT NULL DEFAULT '',
    quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
    updated_at INTEGER,
    UNIQUE(pharmacy_id, medicine_name, strength, form, batch_number, expiry_date)
);
CREATE INDEX IF NOT EXISTS pharmacy_stock_lots_medicine_idx ON pharmacy_stock_lots(medicine_name, strength, form, expiry_date);

INSERT OR IGNORE INTO pharmacy_stock_lots
    (id, pharmacy_id, medicine_name, strength, form, batch_number, expiry_date, quantity, updated_at)
SELECT 'legacy-' || id, pharmacy_id, medicine_name, strength, form, 'LEGACY-' || id, '', quantity, updated_at
FROM pharmacy_stock;
