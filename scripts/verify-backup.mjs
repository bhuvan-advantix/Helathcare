import { readFile } from 'node:fs/promises';
import path from 'node:path';

const backupDir = process.argv[2];
if (!backupDir) throw new Error('Usage: node scripts/verify-backup.mjs <backup-folder>');

const dataPath = path.join(backupDir, 'database-data.json');
const schemaPath = path.join(backupDir, 'database-schema.sql');
const data = JSON.parse(await readFile(dataPath, 'utf8'));
const schema = await readFile(schemaPath, 'utf8');

if (!Array.isArray(data.tables) || !data.data || typeof data.data !== 'object') {
    throw new Error('Backup format is invalid: expected tables and data sections.');
}

const missingData = data.tables.filter((table) => !Object.prototype.hasOwnProperty.call(data.data, table));
if (missingData.length) throw new Error(`Backup is missing data for: ${missingData.join(', ')}`);

const missingSchema = data.tables.filter((table) => !new RegExp(`(?:CREATE TABLE|CREATE UNIQUE INDEX|CREATE INDEX)[^;]*\\b${table}\\b`, 'i').test(schema));
if (missingSchema.length) throw new Error(`Backup schema is missing objects for: ${missingSchema.join(', ')}`);

const rowCounts = Object.fromEntries(data.tables.map((table) => [table, data.data[table].length]));
console.log('Backup verification passed.');
console.log(`Tables: ${data.tables.length}`);
console.log(`Created at: ${data.createdAt}`);
console.log('Row counts:', JSON.stringify(rowCounts));
