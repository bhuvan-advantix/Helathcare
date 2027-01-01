import 'dotenv/config';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { createClient } from '@libsql/client';

const rawUrl = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
const configuredKey = process.env.PHI_ENCRYPTION_KEY || process.env.ABDM_IDENTIFIER_ENCRYPTION_KEY;
if (!rawUrl || !authToken) throw new Error('TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are required.');
if (!configuredKey) throw new Error('PHI_ENCRYPTION_KEY is required to encrypt pharmacy fields.');

const key = /^[0-9a-f]{64}$/i.test(configuredKey) ? Buffer.from(configuredKey, 'hex') : Buffer.from(configuredKey, 'base64');
if (key.length !== 32) throw new Error('PHI_ENCRYPTION_KEY must decode to exactly 32 bytes.');
const prefix = 'enc:v1:';

function decrypt(value) {
    if (!value.startsWith(prefix)) return value;
    const [ivText, tagText, ciphertextText] = value.slice(prefix.length).split(':');
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertextText, 'base64url')), decipher.final()]).toString('utf8');
}

function encrypt(value) {
    if (value.startsWith(prefix)) return value;
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return `${prefix}${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${ciphertext.toString('base64url')}`;
}

function emailHash(email) {
    return createHmac('sha256', key).update(`pharmacy-email:v1:${email.trim().toLowerCase()}`).digest('hex');
}

function medicineNameHash(name) {
    const normalized = name.trim().toLowerCase().replace(/\s+/g, ' ');
    return createHmac('sha256', key).update(`pharmacy-medicine:v1:${normalized}`).digest('hex');
}

const url = rawUrl.startsWith('libsql://') ? rawUrl.replace(/^libsql:\/\//, 'https://') : rawUrl;
const client = createClient({ url, authToken });
try {
    const { rows } = await client.execute('SELECT id, pharmacy_name, email, contact_name, phone, address, license_number, email_hash FROM pharmacy_accounts');
    const stockRows = (await client.execute('SELECT id, medicine_name FROM pharmacy_stock_lots')).rows;
    const auditRows = (await client.execute('SELECT id, medicine_name FROM pharmacy_stock_audit')).rows;
    const tx = await client.transaction('write');
    try {
        for (const row of rows) {
            const email = decrypt(String(row.email));
            await tx.execute({
                sql: 'UPDATE pharmacy_accounts SET pharmacy_name = ?, email = ?, email_hash = ?, contact_name = ?, phone = ?, address = ?, license_number = ? WHERE id = ?',
                args: [encrypt(String(row.pharmacy_name)), encrypt(String(row.email)), row.email_hash || emailHash(email), encrypt(String(row.contact_name)), encrypt(String(row.phone)), encrypt(String(row.address)), encrypt(String(row.license_number)), String(row.id)],
            });
        }
        for (const row of stockRows) {
            const name = decrypt(String(row.medicine_name));
            await tx.execute({
                sql: 'UPDATE pharmacy_stock_lots SET medicine_name = ?, medicine_name_hash = ? WHERE id = ?',
                args: [encrypt(String(row.medicine_name)), medicineNameHash(name), String(row.id)],
            });
        }
        await tx.execute('DROP TRIGGER IF EXISTS pharmacy_stock_audit_prevent_update');
        await tx.execute('DROP TRIGGER IF EXISTS pharmacy_stock_audit_prevent_delete');
        for (const row of auditRows) {
            await tx.execute({
                sql: 'UPDATE pharmacy_stock_audit SET medicine_name = ? WHERE id = ?',
                args: [encrypt(String(row.medicine_name)), String(row.id)],
            });
        }
        await tx.execute(`CREATE TRIGGER pharmacy_stock_audit_prevent_update
            BEFORE UPDATE ON pharmacy_stock_audit
            BEGIN SELECT RAISE(ABORT, 'pharmacy stock audit rows are append-only'); END`);
        await tx.execute(`CREATE TRIGGER pharmacy_stock_audit_prevent_delete
            BEFORE DELETE ON pharmacy_stock_audit
            BEGIN SELECT RAISE(ABORT, 'pharmacy stock audit rows are append-only'); END`);
        await tx.commit();
    } catch (error) {
        await tx.rollback();
        throw error;
    }
    console.log(`Encrypted pharmacy names and contact/licence fields for ${rows.length} account(s), ${stockRows.length} stock lot(s), and ${auditRows.length} audit row(s).`);
} finally {
    await client.close();
}
