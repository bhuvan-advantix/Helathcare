-- ABDM database-readiness completion (additive only)
-- No existing table, column, relationship, or record is altered.

CREATE TABLE IF NOT EXISTS abdm_organizations (
  id TEXT PRIMARY KEY NOT NULL,
  organization_type TEXT NOT NULL,
  name TEXT NOT NULL,
  hfr_id_encrypted TEXT,
  hfr_id_hash TEXT,
  registration_number TEXT,
  registration_authority TEXT,
  address_json TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(hfr_id_hash)
);

CREATE INDEX IF NOT EXISTS abdm_organizations_type_idx
  ON abdm_organizations(organization_type);
CREATE INDEX IF NOT EXISTS abdm_organizations_registration_idx
  ON abdm_organizations(registration_number);

CREATE TABLE IF NOT EXISTS abdm_practitioners (
  id TEXT PRIMARY KEY NOT NULL,
  doctor_id TEXT REFERENCES doctors(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  hpr_id_encrypted TEXT,
  hpr_id_hash TEXT,
  professional_registration_number TEXT,
  professional_registration_authority TEXT,
  qualification TEXT,
  specialization TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected', 'expired')),
  verified_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(doctor_id),
  UNIQUE(hpr_id_hash)
);

CREATE INDEX IF NOT EXISTS abdm_practitioners_registration_idx
  ON abdm_practitioners(professional_registration_number);
CREATE INDEX IF NOT EXISTS abdm_practitioners_status_idx
  ON abdm_practitioners(verification_status);

CREATE TABLE IF NOT EXISTS abdm_practitioner_roles (
  id TEXT PRIMARY KEY NOT NULL,
  practitioner_id TEXT NOT NULL REFERENCES abdm_practitioners(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL REFERENCES abdm_organizations(id) ON DELETE CASCADE,
  role_code TEXT NOT NULL,
  role_display TEXT,
  period_start INTEGER,
  period_end INTEGER,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(practitioner_id, organization_id, role_code)
);

CREATE INDEX IF NOT EXISTS abdm_practitioner_roles_practitioner_idx
  ON abdm_practitioner_roles(practitioner_id);
CREATE INDEX IF NOT EXISTS abdm_practitioner_roles_organization_idx
  ON abdm_practitioner_roles(organization_id);

CREATE TABLE IF NOT EXISTS abdm_encounters (
  id TEXT PRIMARY KEY NOT NULL,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  practitioner_id TEXT REFERENCES abdm_practitioners(id) ON DELETE SET NULL,
  organization_id TEXT REFERENCES abdm_organizations(id) ON DELETE SET NULL,
  source_table TEXT,
  source_record_id TEXT,
  encounter_class TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'arrived', 'in-progress', 'on-hold', 'finished', 'cancelled', 'entered-in-error')),
  period_start INTEGER,
  period_end INTEGER,
  reason_code_system TEXT,
  reason_code TEXT,
  reason_display TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(source_table, source_record_id)
);

CREATE INDEX IF NOT EXISTS abdm_encounters_patient_time_idx
  ON abdm_encounters(patient_id, period_start);
CREATE INDEX IF NOT EXISTS abdm_encounters_status_idx
  ON abdm_encounters(status);

CREATE TABLE IF NOT EXISTS abdm_clinical_resources (
  id TEXT PRIMARY KEY NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN (
    'Patient', 'Practitioner', 'Organization', 'PractitionerRole', 'Encounter',
    'Composition', 'DiagnosticReport', 'Observation', 'Specimen',
    'MedicationRequest', 'Condition', 'AllergyIntolerance', 'Procedure',
    'DocumentReference', 'Binary'
  )),
  resource_id TEXT NOT NULL,
  patient_id TEXT REFERENCES patients(id) ON DELETE SET NULL,
  encounter_id TEXT REFERENCES abdm_encounters(id) ON DELETE SET NULL,
  practitioner_id TEXT REFERENCES abdm_practitioners(id) ON DELETE SET NULL,
  organization_id TEXT REFERENCES abdm_organizations(id) ON DELETE SET NULL,
  resource_metadata_id TEXT REFERENCES abdm_resource_metadata(id) ON DELETE SET NULL,
  profile_url TEXT NOT NULL,
  fhir_version TEXT NOT NULL DEFAULT '4.0.1',
  resource_version INTEGER NOT NULL DEFAULT 1 CHECK (resource_version > 0),
  resource_status TEXT NOT NULL DEFAULT 'active',
  source_table TEXT,
  source_record_id TEXT,
  payload_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  effective_at INTEGER,
  last_updated INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(resource_type, resource_id, resource_version)
);

CREATE INDEX IF NOT EXISTS abdm_clinical_resources_patient_idx
  ON abdm_clinical_resources(patient_id, resource_type);
CREATE INDEX IF NOT EXISTS abdm_clinical_resources_source_idx
  ON abdm_clinical_resources(source_table, source_record_id);
CREATE INDEX IF NOT EXISTS abdm_clinical_resources_hash_idx
  ON abdm_clinical_resources(payload_hash);

CREATE TABLE IF NOT EXISTS abdm_consent_artifacts (
  id TEXT PRIMARY KEY NOT NULL,
  consent_record_id TEXT NOT NULL REFERENCES abdm_consent_records(id) ON DELETE CASCADE,
  artifact_type TEXT NOT NULL,
  artifact_version INTEGER NOT NULL DEFAULT 1 CHECK (artifact_version > 0),
  artifact_json TEXT NOT NULL,
  artifact_hash TEXT NOT NULL,
  requester_type TEXT NOT NULL,
  requester_id TEXT,
  receiver_type TEXT NOT NULL,
  receiver_id TEXT,
  issued_at INTEGER NOT NULL,
  valid_from INTEGER,
  valid_to INTEGER,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE(consent_record_id, artifact_version),
  UNIQUE(artifact_hash)
);

CREATE INDEX IF NOT EXISTS abdm_consent_artifacts_consent_idx
  ON abdm_consent_artifacts(consent_record_id);
CREATE INDEX IF NOT EXISTS abdm_consent_artifacts_receiver_idx
  ON abdm_consent_artifacts(receiver_type, receiver_id);

CREATE TABLE IF NOT EXISTS abdm_identifier_verifications (
  id TEXT PRIMARY KEY NOT NULL,
  identifier_id TEXT NOT NULL REFERENCES abdm_identifiers(id) ON DELETE CASCADE,
  verification_status TEXT NOT NULL
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected', 'expired')),
  verification_method TEXT,
  verification_reference TEXT,
  verified_by TEXT,
  verified_at INTEGER,
  valid_from INTEGER,
  valid_to INTEGER,
  supersedes_id TEXT REFERENCES abdm_identifier_verifications(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS abdm_identifier_verifications_identifier_idx
  ON abdm_identifier_verifications(identifier_id, created_at);
CREATE INDEX IF NOT EXISTS abdm_identifier_verifications_status_idx
  ON abdm_identifier_verifications(verification_status);

CREATE TABLE IF NOT EXISTS abdm_document_versions (
  id TEXT PRIMARY KEY NOT NULL,
  document_id TEXT NOT NULL REFERENCES abdm_documents(id) ON DELETE CASCADE,
  document_version INTEGER NOT NULL CHECK (document_version > 0),
  storage_uri TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  size_bytes INTEGER CHECK (size_bytes IS NULL OR size_bytes >= 0),
  mime_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'current'
    CHECK (status IN ('current', 'superseded', 'entered-in-error')),
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(document_id, document_version),
  UNIQUE(content_hash)
);

CREATE INDEX IF NOT EXISTS abdm_document_versions_document_idx
  ON abdm_document_versions(document_id, document_version);
