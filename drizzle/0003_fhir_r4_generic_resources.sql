-- Generic HL7 FHIR R4 readiness (additive only).
-- Existing application and ABDM tables/data are preserved.

CREATE TABLE IF NOT EXISTS fhir_resource_records (
  id TEXT PRIMARY KEY NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN (
    'Patient', 'Practitioner', 'PractitionerRole', 'Organization', 'Location',
    'Encounter', 'Condition', 'Observation', 'DiagnosticReport', 'Specimen',
    'Medication', 'MedicationRequest', 'AllergyIntolerance', 'Procedure',
    'DocumentReference', 'Provenance'
  )),
  resource_id TEXT NOT NULL,
  fhir_version TEXT NOT NULL DEFAULT '4.0.1' CHECK (fhir_version = '4.0.1'),
  profile_url TEXT,
  version_id TEXT NOT NULL DEFAULT '1',
  resource_status TEXT NOT NULL DEFAULT 'active',
  source_table TEXT,
  source_record_id TEXT,
  patient_id TEXT REFERENCES patients(id) ON DELETE SET NULL,
  payload_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  last_updated INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(resource_type, resource_id, version_id)
);

CREATE INDEX IF NOT EXISTS fhir_resource_records_patient_idx
  ON fhir_resource_records(patient_id, resource_type);
CREATE INDEX IF NOT EXISTS fhir_resource_records_source_idx
  ON fhir_resource_records(source_table, source_record_id);
CREATE INDEX IF NOT EXISTS fhir_resource_records_hash_idx
  ON fhir_resource_records(payload_hash);

CREATE TABLE IF NOT EXISTS fhir_resource_history (
  id TEXT PRIMARY KEY NOT NULL,
  resource_record_id TEXT NOT NULL REFERENCES fhir_resource_records(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  version_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  changed_by TEXT,
  change_reason TEXT,
  changed_at INTEGER NOT NULL,
  UNIQUE(resource_type, resource_id, version_id)
);

CREATE INDEX IF NOT EXISTS fhir_resource_history_resource_idx
  ON fhir_resource_history(resource_type, resource_id, changed_at);

CREATE TABLE IF NOT EXISTS fhir_reference_links (
  id TEXT PRIMARY KEY NOT NULL,
  source_resource_id TEXT NOT NULL REFERENCES fhir_resource_records(id) ON DELETE CASCADE,
  reference_path TEXT NOT NULL,
  target_resource_id TEXT REFERENCES fhir_resource_records(id) ON DELETE SET NULL,
  reference_text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(source_resource_id, reference_path, reference_text)
);

CREATE INDEX IF NOT EXISTS fhir_reference_links_source_idx
  ON fhir_reference_links(source_resource_id);
CREATE INDEX IF NOT EXISTS fhir_reference_links_target_idx
  ON fhir_reference_links(target_resource_id);
