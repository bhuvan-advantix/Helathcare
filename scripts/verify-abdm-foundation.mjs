import 'dotenv/config';
import { createClient } from '@libsql/client';

if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
  throw new Error('TURSO_DATABASE_URL or TURSO_AUTH_TOKEN is missing from .env');
}

const client = createClient({
  url: process.env.TURSO_DATABASE_URL.replace(/^libsql:\/\//, 'https://'),
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const expectedTables = [
  'abdm_identifiers',
  'abdm_resource_metadata',
  'abdm_consent_records',
  'abdm_audit_events',
  'abdm_documents',
  'abdm_terminology_mappings',
  'abdm_exchange_transactions',
];

const expectedObjects = await client.execute(`
  SELECT type, name, tbl_name, sql
  FROM sqlite_master
  WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'
  ORDER BY type, name
`);

const tableRows = expectedObjects.rows.filter((row) => row.type === 'table');
const indexRows = expectedObjects.rows.filter((row) => row.type === 'index');
const tableNames = new Set(tableRows.map((row) => String(row.name)));
const missingTables = expectedTables.filter((name) => !tableNames.has(name));

if (missingTables.length > 0) {
  throw new Error(`Missing ABDM tables: ${missingTables.join(', ')}`);
}

const foreignKeys = {};
for (const table of expectedTables) {
  const result = await client.execute(`PRAGMA foreign_key_list("${table}")`);
  foreignKeys[table] = result.rows.length;
}

const violations = await client.execute('PRAGMA foreign_key_check');
if (violations.rows.length > 0) {
  throw new Error(`Foreign-key violations found: ${violations.rows.length}`);
}

const counts = {};
for (const table of expectedTables) {
  const result = await client.execute(`SELECT COUNT(*) AS count FROM "${table}"`);
  counts[table] = Number(result.rows[0].count);
}

console.log('ABDM foundation verification passed.');
console.log(`ABDM tables: ${expectedTables.length}`);
console.log(`ABDM indexes detected: ${indexRows.filter((row) => String(row.name).startsWith('abdm_')).length}`);
console.log(`Foreign-key violations: ${violations.rows.length}`);
console.log('Rows in new tables:', JSON.stringify(counts));
console.log('Foreign keys per new table:', JSON.stringify(foreignKeys));
