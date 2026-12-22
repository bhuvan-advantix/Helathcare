import 'dotenv/config';
import { createClient } from '@libsql/client';

if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) throw new Error('TURSO_DATABASE_URL or TURSO_AUTH_TOKEN is missing from .env');
const client = createClient({ url: process.env.TURSO_DATABASE_URL.replace(/^libsql:\/\//, 'https://'), authToken: process.env.TURSO_AUTH_TOKEN });
const expected = {
  fhir_resource_records: ['resource_type', 'resource_id', 'fhir_version', 'profile_url', 'version_id', 'source_table', 'source_record_id', 'patient_id', 'payload_json', 'payload_hash', 'last_updated'],
  fhir_resource_history: ['resource_record_id', 'resource_type', 'resource_id', 'version_id', 'payload_json', 'payload_hash', 'changed_at'],
  fhir_reference_links: ['source_resource_id', 'reference_path', 'target_resource_id', 'reference_text'],
};

for (const [table, columns] of Object.entries(expected)) {
  const result = await client.execute(`PRAGMA table_info("${table}")`);
  const actual = new Set(result.rows.map(row => String(row.name)));
  const missing = columns.filter(column => !actual.has(column));
  if (missing.length) throw new Error(`${table} missing columns: ${missing.join(', ')}`);
}
const violations = await client.execute('PRAGMA foreign_key_check');
if (violations.rows.length) throw new Error(`Foreign-key violations: ${violations.rows.length}`);
const versionCheck = await client.execute("SELECT COUNT(*) AS count FROM fhir_resource_records WHERE fhir_version <> '4.0.1'");
if (Number(versionCheck.rows[0].count) !== 0) throw new Error('Non-R4 records found in fhir_resource_records.');
const counts = {};
for (const table of Object.keys(expected)) {
  const result = await client.execute(`SELECT COUNT(*) AS count FROM "${table}"`);
  counts[table] = Number(result.rows[0].count);
}
console.log('FHIR R4 database verification passed.');
console.log('Tables checked:', Object.keys(expected).length);
console.log('Foreign-key violations:', violations.rows.length);
console.log('Rows in new FHIR tables:', JSON.stringify(counts));
