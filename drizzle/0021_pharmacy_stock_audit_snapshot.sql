-- Seed an initial audit snapshot for stock rows that existed before audit logging.
INSERT INTO pharmacy_stock_audit (
    id, pharmacy_id, actor_pharmacy_id, stock_lot_id, action, medicine_name,
    medicine_code_system, medicine_code, strength, form, batch_number, expiry_date,
    quantity_before, quantity_after, quantity_delta, event_at
)
SELECT
    lower(hex(randomblob(16))), s.pharmacy_id, s.pharmacy_id, s.id, 'initial_stock_snapshot', s.medicine_name,
    s.medicine_code_system, s.medicine_code, s.strength, s.form, s.batch_number, s.expiry_date,
    NULL, s.quantity, NULL, COALESCE(s.updated_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
FROM pharmacy_stock_lots s
WHERE NOT EXISTS (
    SELECT 1 FROM pharmacy_stock_audit a WHERE a.stock_lot_id = s.id
);
