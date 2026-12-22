import 'dotenv/config';
import { createClient } from '@libsql/client';

if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) throw new Error('TURSO_DATABASE_URL or TURSO_AUTH_TOKEN is missing from .env');
const client = createClient({ url: process.env.TURSO_DATABASE_URL.replace(/^libsql:\/\//, 'https://'), authToken: process.env.TURSO_AUTH_TOKEN });
const info = await client.execute("PRAGMA table_info('interoperability_settings')");
const required = ['id', 'active_standard', 'updated_by', 'updated_at'];
const columns = new Set(info.rows.map(row => String(row.name)));
const missing = required.filter(column => !columns.has(column));
if (missing.length) throw new Error(`Missing columns: ${missing.join(', ')}`);
const invalid = await client.execute("SELECT COUNT(*) AS count FROM interoperability_settings WHERE active_standard NOT IN ('internal', 'abdm', 'fhir')");
if (Number(invalid.rows[0].count) !== 0) throw new Error('Invalid interoperability standard found.');
const rows = await client.execute('SELECT id, active_standard, updated_by, updated_at FROM interoperability_settings');
console.log('Interoperability settings verification passed.');
console.log(`Rows: ${rows.rows.length}`);
console.log(JSON.stringify(rows.rows));
