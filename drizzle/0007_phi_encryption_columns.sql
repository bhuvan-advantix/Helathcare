-- Adds lookup and dedicated encrypted Aadhaar columns.
-- Existing values are encrypted by the companion one-time application migration.
ALTER TABLE patients ADD COLUMN phone_number_hash TEXT;
ALTER TABLE patients ADD COLUMN aadhaar_encrypted TEXT;
CREATE INDEX IF NOT EXISTS patients_phone_hash_idx ON patients(phone_number_hash);
