import 'server-only';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { patientPayloadKeys } from '@/db/schema';
import { decryptField, encryptField } from '@/lib/security/encrypted-fields';

const PREFIX = 'patient:v1:';

async function getPatientKey(patientId: string): Promise<Buffer | null> {
    let storedRows: typeof patientPayloadKeys.$inferSelect[];
    try {
        storedRows = await db.select().from(patientPayloadKeys)
            .where(eq(patientPayloadKeys.patientId, patientId)).limit(1);
    } catch (error) {
        // Keep deployments functional until the explicitly reviewed migration
        // is applied. The legacy global encryption remains in use in this state.
        if (String(error).toLowerCase().includes('no such table')) return null;
        throw error;
    }
    let [stored] = storedRows;
    if (!stored) {
        const key = randomBytes(32);
        await db.insert(patientPayloadKeys).values({
            patientId,
            wrappedKey: encryptField(key.toString('base64')),
        }).onConflictDoNothing();
        [stored] = await db.select().from(patientPayloadKeys)
            .where(eq(patientPayloadKeys.patientId, patientId)).limit(1);
    }
    if (!stored) throw new Error('Could not initialize patient payload key.');
    const key = Buffer.from(decryptField(stored.wrappedKey), 'base64');
    if (key.length !== 32) throw new Error('Stored patient payload key is invalid.');
    return key;
}

export async function protectPatientPayload(patientId: string | null | undefined, payload: unknown): Promise<string> {
    const serialized = JSON.stringify(payload);
    if (serialized === undefined) throw new Error('FHIR/ABDM payload must be JSON serializable.');
    if (!patientId) return encryptField(serialized);
    const key = await getPatientKey(patientId);
    if (!key) return encryptField(serialized);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(serialized, 'utf8'), cipher.final()]);
    return `${PREFIX}${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${ciphertext.toString('base64url')}`;
}

export async function revealPatientPayload(patientId: string | null | undefined, stored: string): Promise<unknown> {
    // Legacy payloads remain readable until the separately reviewed backfill runs.
    if (stored.startsWith('enc:v1:')) return JSON.parse(decryptField(stored));
    if (!stored.startsWith(PREFIX)) throw new Error('Unsupported FHIR/ABDM payload encoding.');
    if (!patientId) throw new Error('Patient identity is required to decrypt this payload.');
    const parts = stored.slice(PREFIX.length).split(':');
    if (parts.length !== 3 || !parts[0] || !parts[1] || parts[2] === undefined) {
        throw new Error('Invalid patient payload format.');
    }
    const key = await getPatientKey(patientId);
    if (!key) throw new Error('Patient payload key storage is not installed.');
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(parts[0], 'base64url'));
    decipher.setAuthTag(Buffer.from(parts[1], 'base64url'));
    const plaintext = Buffer.concat([
        decipher.update(Buffer.from(parts[2], 'base64url')),
        decipher.final(),
    ]).toString('utf8');
    return JSON.parse(plaintext);
}
