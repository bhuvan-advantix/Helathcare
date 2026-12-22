import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';

const migrationPath = path.join(process.cwd(), 'drizzle', '0005_database_validation_triggers.sql');
const sql = fs.readFileSync(migrationPath, 'utf8');

if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
  throw new Error('TURSO_DATABASE_URL or TURSO_AUTH_TOKEN is missing from .env');
}

const client = createClient({
  url: process.env.TURSO_DATABASE_URL.replace(/^libsql:\/\//, 'https://'),
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const statements = sql
  .split(/\n\n(?=CREATE TRIGGER)/)
  .map((item) => item.trim())
  .filter((item) => item.includes('CREATE TRIGGER'))
  .filter(Boolean)

for (const statement of statements) {
  await client.execute(statement);
}

const triggers = await client.execute(`
  SELECT name FROM sqlite_master
  WHERE type = 'trigger' AND name LIKE '%_validate_%'
  ORDER BY name
`);

console.log(`Database validation triggers applied: ${triggers.rows.length}`);
console.log(triggers.rows.map((row) => row.name).join('\n'));
