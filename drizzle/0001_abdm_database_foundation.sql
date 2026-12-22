-- ABDM-ready database foundation (additive only)
-- FHIR version target: R4 / 4.0.1
-- This migration does not alter existing tables, columns, relationships, or data.

CREATE TABLE IF NOT EXISTS abdm_identifiers (
  id TEXT PRIMARY KEY NOT NULL,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  identifier_system TEXT NOT NULL,
  identifier_type TEXT NOT NULL,
  identifier_value_encrypted TEXT NOT NULL,
  identifier_value_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'entered-in-error')),
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  valid_from INTEGER,
  valid_to INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS abdm_identifiers_system_hash_unique
  ON abdm_identifiers(identifier_system, identifier_value_hash);
CREATE INDEX IF NOT EXISTS abdm_identifiers_patient_idx
  ON abdm_identifiers(patient_id);
CREATE INDEX IF NOT EXISTS abdm_identifiers_status_idx
  ON abdm_identifiers(status);

CREATE TABLE IF NOT EXISTS abdm_resource_metadata (
  id TEXT PRIMARY KEY NOT NULL,
  patient_id TEXT REFERENCES patients(id) ON DELETE SET NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  profile_url TEXT NOT NULL,
  profile_version TEXT,
  fhir_version TEXT NOT NULL DEFAULT '4.0.1',
  source_table TEXT,
  source_record_id TEXT,
  resource_status TEXT NOT NULL DEFAULT 'active',
  resource_version INTEGER NOT NULL DEFAULT 1 CHECK (resource_version > 0),
  payload_hash TEXT,
  last_updated INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(resource_type, resource_id)
);

CREATE INDEX IF NOT EXISTS abdm_resource_metadata_patient_idx
  ON abdm_resource_metadata(patient_id);
CREATE INDEX IF NOT EXISTS abdm_resource_metadata_type_idx
  ON abdm_resource_metadata(resource_type);
CREATE INDEX IF NOT EXISTS abdm_resource_metadata_source_idx
  ON abdm_resource_metadata(source_table, source_record_id);

CREATE TABLE IF NOT EXISTS abdm_consent_records (
  id TEXT PRIMARY KEY NOT NULL,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  consent_handle TEXT,
  consent_artifact_id TEXT,
  purpose TEXT NOT NULL,
  data_categories TEXT NOT NULL DEFAULT '[]',
  date_from INTEGER,
  date_to INTEGER,
  requested_at INTEGER NOT NULL,
  granted_at INTEGER,
  expires_at INTEGER,
  revoked_at INTEGER,
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'granted', 'denied', 'revoked', 'expired')),
  requester_type TEXT NOT NULL,
  requester_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(consent_handle)
);

CREATE INDEX IF NOT EXISTS abdm_consent_patient_status_idx
  ON abdm_consent_records(patient_id, status);
CREATE INDEX IF NOT EXISTS abdm_consent_expiry_idx
  ON abdm_consent_records(expires_at);

CREATE TABLE IF NOT EXISTS abdm_audit_events (
  id TEXT PRIMARY KEY NOT NULL,
  patient_id TEXT REFERENCES patients(id) ON DELETE SET NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL,
  action TEXT NOT NULL,
  purpose TEXT,
  resource_type TEXT,
  resource_id TEXT,
  consent_id TEXT REFERENCES abdm_consent_records(id) ON DELETE SET NULL,
  request_id TEXT,
  source_ip TEXT,
  user_agent TEXT,
  outcome TEXT NOT NULL DEFAULT 'success' CHECK (outcome IN ('success', 'failure', 'denied')),
  metadata_json TEXT,
  previous_event_hash TEXT,
  event_hash TEXT,
  event_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS abdm_audit_patient_time_idx
  ON abdm_audit_events(patient_id, event_at);
CREATE INDEX IF NOT EXISTS abdm_audit_actor_time_idx
  ON abdm_audit_events(actor_user_id, event_at);
CREATE INDEX IF NOT EXISTS abdm_audit_request_idx
  ON abdm_audit_events(request_id);

CREATE TABLE IF NOT EXISTS abdm_documents (
  id TEXT PRIMARY KEY NOT NULL,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  resource_metadata_id TEXT REFERENCES abdm_resource_metadata(id) ON DELETE SET NULL,
  document_type TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  storage_uri TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  size_bytes INTEGER,
  security_label TEXT,
  status TEXT NOT NULL DEFAULT 'current' CHECK (status IN ('current', 'superseded', 'entered-in-error')),
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(content_hash)
);

CREATE INDEX IF NOT EXISTS abdm_documents_patient_idx
  ON abdm_documents(patient_id);
CREATE INDEX IF NOT EXISTS abdm_documents_resource_idx
  ON abdm_documents(resource_metadata_id);

CREATE TABLE IF NOT EXISTS abdm_terminology_mappings (
  id TEXT PRIMARY KEY NOT NULL,
  source_system TEXT NOT NULL,
  source_code TEXT NOT NULL,
  target_system TEXT NOT NULL,
  target_code TEXT NOT NULL,
  target_display TEXT,
  terminology_version TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(source_system, source_code, target_system, target_code, terminology_version)
);

CREATE INDEX IF NOT EXISTS abdm_terminology_source_idx
  ON abdm_terminology_mappings(source_system, source_code);
CREATE INDEX IF NOT EXISTS abdm_terminology_target_idx
  ON abdm_terminology_mappings(target_system, target_code);

CREATE TABLE IF NOT EXISTS abdm_exchange_transactions (
  id TEXT PRIMARY KEY NOT NULL,
  patient_id TEXT REFERENCES patients(id) ON DELETE SET NULL,
  consent_id TEXT REFERENCES abdm_consent_records(id) ON DELETE SET NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  transaction_type TEXT NOT NULL,
  request_id TEXT,
  bundle_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'received', 'acknowledged', 'failed', 'cancelled')),
  payload_hash TEXT,
  response_code TEXT,
  error_code TEXT,
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  requested_at INTEGER NOT NULL,
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(request_id)
);

CREATE INDEX IF NOT EXISTS abdm_exchange_patient_status_idx
  ON abdm_exchange_transactions(patient_id, status);
CREATE INDEX IF NOT EXISTS abdm_exchange_bundle_idx
  ON abdm_exchange_transactions(bundle_id);
CREATE INDEX IF NOT EXISTS abdm_exchange_created_idx
  ON abdm_exchange_transactions(created_at);
