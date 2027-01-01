CREATE TRIGGER pharmacy_stock_audit_prevent_update
BEFORE UPDATE ON pharmacy_stock_audit
BEGIN
    SELECT RAISE(ABORT, 'pharmacy stock audit rows are append-only');
END;

CREATE TRIGGER pharmacy_stock_audit_prevent_delete
BEFORE DELETE ON pharmacy_stock_audit
BEGIN
    SELECT RAISE(ABORT, 'pharmacy stock audit rows are append-only');
END;
