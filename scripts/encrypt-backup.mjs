import { createCipheriv, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const input = process.argv[2];
const output = process.argv[3] || `${input}.enc`;
const keyText = process.env.BACKUP_ENCRYPTION_KEY;

if (!input) throw new Error('Usage: node scripts/encrypt-backup.mjs <backup.zip> [output.enc]');
if (!keyText) throw new Error('BACKUP_ENCRYPTION_KEY is required and must not be committed to Git.');

const key = /^[0-9a-f]{64}$/i.test(keyText)
    ? Buffer.from(keyText, 'hex')
    : Buffer.from(keyText, 'base64');
if (key.length !== 32) throw new Error('BACKUP_ENCRYPTION_KEY must decode to exactly 32 bytes.');

const iv = randomBytes(12);
const cipher = createCipheriv('aes-256-gcm', key, iv);
const encrypted = Buffer.concat([cipher.update(await readFile(input)), cipher.final()]);
const tag = cipher.getAuthTag();
await writeFile(output, Buffer.concat([Buffer.from('NIRAIVA-BACKUP-V1\0'), iv, tag, encrypted]));
console.log(`Encrypted backup written to: ${output}`);
