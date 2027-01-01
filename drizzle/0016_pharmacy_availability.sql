-- Pharmacy registration and patient-facing stock availability. No clinical data is stored here.
CREATE TABLE IF NOT EXISTS pharmacy_accounts (
    id TEXT PRIMARY KEY NOT NULL,
    pharmacy_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    license_number TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    reviewed_at INTEGER,
    created_at INTEGER
);
CREATE INDEX IF NOT EXISTS pharmacy_accounts_status_idx ON pharmacy_accounts(status);
CREATE INDEX IF NOT EXISTS pharmacy_accounts_city_status_idx ON pharmacy_accounts(city, status);

CREATE TABLE IF NOT EXISTS pharmacy_stock (
    id TEXT PRIMARY KEY NOT NULL,
    pharmacy_id TEXT NOT NULL REFERENCES pharmacy_accounts(id) ON DELETE CASCADE,
    medicine_name TEXT NOT NULL,
    strength TEXT NOT NULL DEFAULT '',
    form TEXT NOT NULL DEFAULT '',
    quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
    updated_at INTEGER,
    UNIQUE(pharmacy_id, medicine_name, strength, form)
);
CREATE INDEX IF NOT EXISTS pharmacy_stock_medicine_idx ON pharmacy_stock(medicine_name, strength, form);
