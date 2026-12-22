import 'dotenv/config';
import { createClient } from '@libsql/client';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationPath = path.join(root, 'drizzle', '0002_abdm_readiness_completion.sql');

if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
  throw new Error('TURSO_DATABASE_URL or TURSO_AUTH_TOKEN is missing from .env');
}

const client = createClient({
  url: process.env.TURSO_DATABASE_URL.replace(/^libsql:\/\//, 'https://'),
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const migration = await readFile(migrationPath, 'utf8');
const statements = migration
  .split(';')
  .map((statement) => statement.replace(/--.*$/gm, '').trim())
  .filter(Boolean);

const before = await client.execute(`
  SELECT type, name, tbl_name, sql
  FROM sqlite_master
  WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'
  ORDER BY type, name
`);
const beforeByName = new Map(before.rows.map((row) => [String(row.name), String(row.sql)]));

for (const statement of statements) {
  await client.execute(statement);
}

const after = await client.execute(`
  SELECT type, name, tbl_name, sql
  FROM sqlite_master
  WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'
  ORDER BY type, name
`);

const changedExisting = after.rows
  .filter((row) => beforeByName.has(String(row.name)))
  .filter((row) => beforeByName.get(String(row.name)) !== String(row.sql))
  .map((row) => String(row.name));

if (changedExisting.length > 0) {
  throw new Error(`Existing database objects changed: ${changedExisting.join(', ')}`);
}

const added = after.rows
  .filter((row) => !beforeByName.has(String(row.name)))
  .map((row) => String(row.name));

console.log('ABDM readiness completion migration applied successfully.');
console.log(`Existing objects changed: ${changedExisting.length}`);
console.log(`New objects added: ${added.length}`);
console.log(added.join('\n'));
