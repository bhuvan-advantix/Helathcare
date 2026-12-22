import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { abdmIdentifiers } from '@/db/schema';

const CIPHER = 'aes-256-gcm';
const VERSION = 'v1';

function decodeKey(value: string | undefined, name: string): Buffer {
    if (!value) throw new Error(`${name} is required for ABDM identifier security.`);
    const trimmed = value.trim();
    const key = /^[0-9a-f]{64}$/i.test(trimmed)
        ? Buffer.from(trimmed, 'hex')
        : Buffer.from(trimmed, 'base64');
    if (key.length !== 32) throw new Error(`${name} must decode to exactly 32 bytes.`);
    return key;
}

function encryptionKey(): Buffer {
    return decodeKey(process.env.ABDM_IDENTIFIER_ENCRYPTION_KEY, 'ABDM_IDENTIFIER_ENCRYPTION_KEY');
}

function hashKey(): Buffer {
    return decodeKey(
        process.env.ABDM_IDENTIFIER_HASH_KEY || process.env.ABDM_IDENTIFIER_ENCRYPTION_KEY,
        'ABDM_IDENTIFIER_HASH_KEY or ABDM_IDENTIFIER_ENCRYPTION_KEY',
    );
}

export function encryptAbdmIdentifier(value: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv(CIPHER, encryptionKey(), iv);
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [VERSION, iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join(':');
}

export function decryptAbdmIdentifier(value: string): string {
    const [version, ivText, tagText, ciphertextText] = value.split(':');
    if (version !== VERSION || !ivText || !tagText || !ciphertextText) throw new Error('Unsupported encrypted ABDM identifier format.');
    const decipher = createDecipheriv(CIPHER, encryptionKey(), Buffer.from(ivText, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertextText, 'base64url')), decipher.final()]).toString('utf8');
}

export function hashAbdmIdentifier(value: string): string {
    return createHmac('sha256', hashKey()).update(value.trim()).digest('hex');
}

export function protectAbdmIdentifier(value: string) {
    return { encrypted: encryptAbdmIdentifier(value.trim()), hash: hashAbdmIdentifier(value) };
}

export async function findAbdmIdentifierByValue(system: string, value: string) {
    const [row] = await db.select().from(abdmIdentifiers)
        .where(and(eq(abdmIdentifiers.identifierSystem, system), eq(abdmIdentifiers.identifierValueHash, hashAbdmIdentifier(value))))
        .limit(1);
    return row || null;
}

export function hashAbdmPayload(payload: unknown): string {
    return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
