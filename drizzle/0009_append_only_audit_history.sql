-- Rebuild ABDM audit events without mutable foreign-key actions. Historical
-- identifiers are retained when users, patients, or consent rows are deleted.
CREATE TABLE abdm_audit_events_new (
    id TEXT PRIMARY KEY NOT NULL,
    patient_id TEXT,
    actor_user_id TEXT,
    actor_type TEXT NOT NULL,
    action TEXT NOT NULL,
    purpose TEXT,
    resource_type TEXT,
    resource_id TEXT,
    consent_id TEXT,
    request_id TEXT,
    source_ip TEXT,
    user_agent TEXT,
    outcome TEXT NOT NULL DEFAULT 'success',
    metadata_json TEXT,
    previous_event_hash TEXT,
    event_hash TEXT,
    event_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);

INSERT INTO abdm_audit_events_new (
    id, patient_id, actor_user_id, actor_type, action, purpose, resource_type,
    resource_id, consent_id, request_id, source_ip, user_agent, outcome,
    metadata_json, previous_event_hash, event_hash, event_at, created_at
)
SELECT
    id, patient_id, actor_user_id, actor_type, action, purpose, resource_type,
    resource_id, consent_id, request_id, source_ip, user_agent, outcome,
    metadata_json, previous_event_hash, event_hash, event_at, created_at
FROM abdm_audit_events;

DROP TABLE abdm_audit_events;
ALTER TABLE abdm_audit_events_new RENAME TO abdm_audit_events;

CREATE INDEX abdm_audit_patient_time_idx ON abdm_audit_events(patient_id, event_at);
CREATE INDEX abdm_audit_actor_time_idx ON abdm_audit_events(actor_user_id, event_at);
CREATE INDEX abdm_audit_request_idx ON abdm_audit_events(request_id);

CREATE TRIGGER abdm_audit_events_block_update
BEFORE UPDATE ON abdm_audit_events
BEGIN
    SELECT RAISE(ABORT, 'ABDM audit events are append-only');
END;

CREATE TRIGGER abdm_audit_events_block_delete
BEFORE DELETE ON abdm_audit_events
BEGIN
    SELECT RAISE(ABORT, 'ABDM audit events are append-only');
END;

CREATE TRIGGER fhir_resource_history_block_update
BEFORE UPDATE ON fhir_resource_history
BEGIN
    SELECT RAISE(ABORT, 'FHIR resource history is append-only');
END;

CREATE TRIGGER fhir_resource_history_block_delete
BEFORE DELETE ON fhir_resource_history
BEGIN
    SELECT RAISE(ABORT, 'FHIR resource history is append-only');
END;
