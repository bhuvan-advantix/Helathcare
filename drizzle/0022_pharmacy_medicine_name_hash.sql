ALTER TABLE pharmacy_stock_lots ADD COLUMN medicine_name_hash TEXT;
CREATE INDEX IF NOT EXISTS pharmacy_stock_lots_name_hash_idx
    ON pharmacy_stock_lots(pharmacy_id, medicine_name_hash, strength, form, batch_number, expiry_date);
