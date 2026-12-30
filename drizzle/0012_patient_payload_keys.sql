CREATE TABLE IF NOT EXISTS patient_payload_keys (
  patient_id TEXT PRIMARY KEY NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  wrapped_key TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
