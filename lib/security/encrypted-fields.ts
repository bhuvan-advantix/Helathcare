import 'server-only';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { customType } from 'drizzle-orm/sqlite-core';

const PREFIX = 'enc:v1:';

function fieldKey(): Buffer {
    const configured = process.env.PHI_ENCRYPTION_KEY || process.env.ABDM_IDENTIFIER_ENCRYPTION_KEY;
    if (!configured) throw new Error('PHI_ENCRYPTION_KEY is required to read or write protected health data.');
    const key = /^[0-9a-f]{64}$/i.test(configured)
        ? Buffer.from(configured, 'hex')
        : Buffer.from(configured, 'base64');
    if (key.length !== 32) throw new Error('PHI_ENCRYPTION_KEY must decode to exactly 32 bytes.');
    return key;
}

export function encryptField(value: string): string {
    if (value.startsWith(PREFIX)) return value;
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', fieldKey(), iv);
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return `${PREFIX}${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${ciphertext.toString('base64url')}`;
}

export function decryptField(value: string): string {
    if (!value.startsWith(PREFIX)) return value;
    const parts = value.slice(PREFIX.length).split(':');
    const [ivText, tagText, ciphertextText] = parts;
    // AES-GCM legitimately produces an empty ciphertext for an empty plaintext.
    if (parts.length !== 3 || !ivText || !tagText || ciphertextText === undefined) {
        throw new Error('Invalid encrypted field format.');
    }
    const decipher = createDecipheriv('aes-256-gcm', fieldKey(), Buffer.from(ivText, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertextText, 'base64url')), decipher.final()]).toString('utf8');
}

export function hashLookupValue(value: string | null | undefined): string | null {
    if (!value?.trim()) return null;
    const normalized = value.replace(/\D/g, '') || value.trim().toLowerCase();
    return createHmacSha256(normalized);
}

export function hashEmail(value: string): string {
    return createHmacSha256(`pharmacy-email:v1:${value.trim().toLowerCase()}`);
}

export function hashMedicineName(value: string): string {
    const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ');
    return createHmacSha256(`pharmacy-medicine:v1:${normalized}`);
}

function createHmacSha256(value: string): string {
    return createHmac('sha256', fieldKey()).update(value).digest('hex');
}

export const encryptedText = customType<{ data: string; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => encryptField(value),
    fromDriver: (value) => decryptField(value),
});

export const encryptedJson = customType<{ data: unknown; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => encryptField(JSON.stringify(value)),
    fromDriver: (value) => JSON.parse(decryptField(value)),
});
