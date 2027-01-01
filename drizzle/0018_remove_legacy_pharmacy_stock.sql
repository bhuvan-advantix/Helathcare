-- Preserve any remaining legacy stock before retiring the pre-batch table.
INSERT OR IGNORE INTO pharmacy_stock_lots
    (id, pharmacy_id, medicine_name, strength, form, batch_number, expiry_date, quantity, updated_at)
SELECT 'legacy-' || id, pharmacy_id, medicine_name, strength, form, 'LEGACY-' || id, '', quantity, updated_at
FROM pharmacy_stock;

DROP TABLE pharmacy_stock;
