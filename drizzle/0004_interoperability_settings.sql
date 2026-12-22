-- Persistent admin-controlled interoperability standard.
-- Additive only: no existing table, column, relationship, or row is modified.

CREATE TABLE IF NOT EXISTS interoperability_settings (
  id TEXT PRIMARY KEY NOT NULL,
  active_standard TEXT NOT NULL DEFAULT 'internal'
    CHECK (active_standard IN ('internal', 'abdm', 'fhir')),
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);
