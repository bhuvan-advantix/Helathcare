import 'dotenv/config';
import { createClient } from '@libsql/client';

if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
  throw new Error('TURSO_DATABASE_URL or TURSO_AUTH_TOKEN is missing from .env');
}

const client = createClient({
  url: process.env.TURSO_DATABASE_URL.replace(/^libsql:\/\//, 'https://'),
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const expected = {
  abdm_identifiers: ['patient_id', 'identifier_system', 'identifier_value_encrypted', 'identifier_value_hash', 'status'],
  abdm_identifier_verifications: ['identifier_id', 'verification_status', 'verification_method', 'created_at'],
  abdm_organizations: ['organization_type', 'name', 'hfr_id_encrypted', 'hfr_id_hash'],
  abdm_practitioners: ['doctor_id', 'hpr_id_encrypted', 'hpr_id_hash', 'professional_registration_number'],
  abdm_practitioner_roles: ['practitioner_id', 'organization_id', 'role_code'],
  abdm_encounters: ['patient_id', 'encounter_class', 'status', 'period_start'],
  abdm_clinical_resources: ['resource_type', 'resource_id', 'patient_id', 'payload_json', 'payload_hash', 'fhir_version'],
  abdm_consent_records: ['patient_id', 'purpose', 'data_categories', 'status', 'requester_type'],
  abdm_consent_artifacts: ['consent_record_id', 'artifact_json', 'artifact_hash', 'receiver_type'],
  abdm_audit_events: ['actor_type', 'action', 'outcome', 'consent_id', 'request_id', 'event_hash'],
  abdm_documents: ['patient_id', 'mime_type', 'storage_uri', 'content_hash'],
  abdm_document_versions: ['document_id', 'document_version', 'content_hash'],
  abdm_terminology_mappings: ['source_system', 'source_code', 'target_system', 'target_code'],
  abdm_exchange_transactions: ['direction', 'transaction_type', 'status', 'request_id'],
};

const tableInfo = new Map();
for (const table of Object.keys(expected)) {
  const result = await client.execute(`PRAGMA table_info("${table}")`);
  const columns = new Set(result.rows.map((row) => String(row.name)));
  tableInfo.set(table, columns);
  const missing = expected[table].filter((column) => !columns.has(column));
  if (missing.length) throw new Error(`${table} missing columns: ${missing.join(', ')}`);
}

const foreignKeys = await client.execute('PRAGMA foreign_key_check');
if (foreignKeys.rows.length) throw new Error(`Foreign-key violations: ${foreignKeys.rows.length}`);

const objects = await client.execute(`
  SELECT type, name FROM sqlite_master
  WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name LIKE 'abdm_%'
`);
const indexes = objects.rows.filter((row) => row.type === 'index').length;

const passwordTables = ['users', 'lab_accounts', 'staff_accounts'];
const passwordChecks = {};
for (const table of passwordTables) {
  const result = await client.execute(`SELECT COUNT(*) AS total, SUM(CASE WHEN password LIKE '$2%' THEN 1 ELSE 0 END) AS bcrypt FROM "${table}"`);
  passwordChecks[table] = { total: Number(result.rows[0].total), bcrypt: Number(result.rows[0].bcrypt || 0) };
}

const counts = {};
for (const table of Object.keys(expected)) {
  const result = await client.execute(`SELECT COUNT(*) AS count FROM "${table}"`);
  counts[table] = Number(result.rows[0].count);
}

console.log('ABDM readiness verification passed.');
console.log(`Required tables checked: ${Object.keys(expected).length}`);
console.log(`ABDM indexes detected: ${indexes}`);
console.log(`Foreign-key violations: ${foreignKeys.rows.length}`);
console.log('New-table row counts:', JSON.stringify(counts));
console.log('Password hash coverage:', JSON.stringify(passwordChecks));
