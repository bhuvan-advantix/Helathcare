import 'dotenv/config';
import { createClient } from '@libsql/client';
import { randomUUID } from 'node:crypto';

if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
  throw new Error('TURSO_DATABASE_URL or TURSO_AUTH_TOKEN is missing from .env');
}

const client = createClient({
  url: process.env.TURSO_DATABASE_URL.replace(/^libsql:\/\//, 'https://'),
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const patient = (await client.execute('SELECT id FROM patients LIMIT 1')).rows[0];
if (!patient) {
  console.log('Synthetic database test skipped: no patient exists to satisfy the patient foreign key.');
  process.exit(0);
}

const now = Date.now();
const id = (name) => `synthetic-abdm-${name}-${randomUUID()}`;
const ids = {
  organization: id('organization'), practitioner: id('practitioner'), role: id('role'),
  encounter: id('encounter'), metadata: id('metadata'), resource: id('resource'),
  consent: id('consent'), artifact: id('artifact'), identifier: id('identifier'),
  verification: id('verification'), document: id('document'), documentVersion: id('document-version'),
  audit: id('audit'), exchange: id('exchange'),
};
const inserted = [];
const exec = async (sql, args = []) => { await client.execute({ sql, args }); };

try {
  await exec(`INSERT INTO abdm_organizations
    (id, organization_type, name, active, created_at, updated_at)
    VALUES (?, 'hospital', 'Synthetic ABDM Test Hospital', 1, ?, ?)`, [ids.organization, now, now]);
  inserted.push(['abdm_organizations', ids.organization]);

  await exec(`INSERT INTO abdm_practitioners
    (id, name, professional_registration_number, verification_status, active, created_at, updated_at)
    VALUES (?, 'Synthetic ABDM Practitioner', 'SYNTHETIC-REG-001', 'verified', 1, ?, ?)`, [ids.practitioner, now, now]);
  inserted.push(['abdm_practitioners', ids.practitioner]);

  await exec(`INSERT INTO abdm_practitioner_roles
    (id, practitioner_id, organization_id, role_code, active, created_at, updated_at)
    VALUES (?, ?, ?, 'doctor', 1, ?, ?)`, [ids.role, ids.practitioner, ids.organization, now, now]);
  inserted.push(['abdm_practitioner_roles', ids.role]);

  await exec(`INSERT INTO abdm_encounters
    (id, patient_id, practitioner_id, organization_id, encounter_class, status, period_start, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'ambulatory', 'finished', ?, ?, ?)`, [ids.encounter, patient.id, ids.practitioner, ids.organization, now, now, now]);
  inserted.push(['abdm_encounters', ids.encounter]);

  await exec(`INSERT INTO abdm_resource_metadata
    (id, patient_id, resource_type, resource_id, profile_url, fhir_version, last_updated, created_at, updated_at)
    VALUES (?, ?, 'Observation', ?, 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/ObservationVitalSigns', '4.0.1', ?, ?, ?)`, [ids.metadata, patient.id, ids.resource, now, now, now]);
  inserted.push(['abdm_resource_metadata', ids.metadata]);

  await exec(`INSERT INTO abdm_clinical_resources
    (id, resource_type, resource_id, patient_id, encounter_id, practitioner_id, organization_id,
     resource_metadata_id, profile_url, payload_json, payload_hash, last_updated, created_at, updated_at)
    VALUES (?, 'Observation', ?, ?, ?, ?, ?, ?, 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/ObservationVitalSigns', ?, ?, ?, ?, ?)`,
    [ids.resource, ids.resource, patient.id, ids.encounter, ids.practitioner, ids.organization, ids.metadata, '{}', 'synthetic-hash', now, now, now]);
  inserted.push(['abdm_clinical_resources', ids.resource]);

  await exec(`INSERT INTO abdm_consent_records
    (id, patient_id, purpose, data_categories, requested_at, status, requester_type, created_at, updated_at)
    VALUES (?, ?, 'synthetic-validation', '[]', ?, 'granted', 'synthetic', ?, ?)`, [ids.consent, patient.id, now, now, now]);
  inserted.push(['abdm_consent_records', ids.consent]);

  await exec(`INSERT INTO abdm_consent_artifacts
    (id, consent_record_id, artifact_type, artifact_json, artifact_hash, requester_type, receiver_type, issued_at, created_at)
    VALUES (?, ?, 'synthetic', '{}', ?, 'synthetic', 'synthetic', ?, ?)`, [ids.artifact, ids.consent, `hash-${ids.artifact}`, now, now]);
  inserted.push(['abdm_consent_artifacts', ids.artifact]);

  await exec(`INSERT INTO abdm_identifiers
    (id, patient_id, identifier_system, identifier_type, identifier_value_encrypted, identifier_value_hash, created_at, updated_at)
    VALUES (?, ?, 'https://synthetic.example/id', 'test', 'v1:test', 'synthetic-identifier-hash', ?, ?)`, [ids.identifier, patient.id, now, now]);
  inserted.push(['abdm_identifiers', ids.identifier]);

  await exec(`INSERT INTO abdm_identifier_verifications
    (id, identifier_id, verification_status, verification_method, verified_at, created_at)
    VALUES (?, ?, 'verified', 'synthetic-test', ?, ?)`, [ids.verification, ids.identifier, now, now]);
  inserted.push(['abdm_identifier_verifications', ids.verification]);

  await exec(`INSERT INTO abdm_documents
    (id, patient_id, document_type, mime_type, storage_uri, content_hash, created_at, updated_at)
    VALUES (?, ?, 'synthetic-report', 'application/pdf', 'https://synthetic.example/report.pdf', ?, ?, ?)`, [ids.document, patient.id, `hash-${ids.document}`, now, now]);
  inserted.push(['abdm_documents', ids.document]);

  await exec(`INSERT INTO abdm_document_versions
    (id, document_id, document_version, storage_uri, content_hash, mime_type, created_at)
    VALUES (?, ?, 1, 'https://synthetic.example/report-v1.pdf', ?, 'application/pdf', ?)`, [ids.documentVersion, ids.document, `hash-${ids.documentVersion}`, now]);
  inserted.push(['abdm_document_versions', ids.documentVersion]);

  await exec(`INSERT INTO abdm_audit_events
    (id, patient_id, actor_type, action, purpose, consent_id, request_id, outcome, event_at, created_at)
    VALUES (?, ?, 'synthetic', 'export', 'synthetic-validation', ?, ?, 'success', ?, ?)`, [ids.audit, patient.id, ids.consent, ids.exchange, now, now]);
  inserted.push(['abdm_audit_events', ids.audit]);

  await exec(`INSERT INTO abdm_exchange_transactions
    (id, patient_id, consent_id, direction, transaction_type, request_id, status, requested_at, created_at, updated_at)
    VALUES (?, ?, ?, 'outbound', 'synthetic-validation', ?, 'acknowledged', ?, ?, ?)`, [ids.exchange, patient.id, ids.consent, ids.exchange, now, now, now]);
  inserted.push(['abdm_exchange_transactions', ids.exchange]);

  let checkRejected = false;
  try {
    await exec(`INSERT INTO abdm_clinical_resources
      (id, resource_type, resource_id, profile_url, payload_json, payload_hash, last_updated, created_at, updated_at)
      VALUES (?, 'NotAResource', ?, 'synthetic', '{}', 'bad', ?, ?, ?)`, [id('invalid'), id('invalid'), now, now, now]);
  } catch {
    checkRejected = true;
  }
  if (!checkRejected) throw new Error('CHECK constraint test failed: invalid resource type was accepted.');

  console.log('Synthetic ABDM database constraint test passed.');
  console.log(`Synthetic records created and cleaned: ${inserted.length}`);
} finally {
  for (const [table, rowId] of inserted.reverse()) {
    await exec(`DELETE FROM "${table}" WHERE id = ?`, [rowId]);
  }
}
