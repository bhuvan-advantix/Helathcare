import 'dotenv/config';
import { createHmac } from 'node:crypto';
import { createClient } from '@libsql/client';

const keyText = process.env.ABDM_AUDIT_HMAC_KEY;
if (!keyText) throw new Error('ABDM_AUDIT_HMAC_KEY is required to backfill the audit chain.');
const key = Buffer.from(keyText, /^[0-9a-f]{64}$/i.test(keyText) ? 'hex' : 'base64');
if (key.length !== 32) throw new Error('ABDM_AUDIT_HMAC_KEY must decode to exactly 32 bytes.');

const rawUrl = process.env.TURSO_DATABASE_URL;
if (!rawUrl || !process.env.TURSO_AUTH_TOKEN) throw new Error('Turso credentials are required.');
const client = createClient({
    url: rawUrl.startsWith('libsql://') ? rawUrl.replace(/^libsql:\/\//, 'https://') : rawUrl,
    authToken: process.env.TURSO_AUTH_TOKEN,
});

const tx = await client.transaction('write');
try {
    const result = await tx.execute(`SELECT id, patient_id, actor_user_id, actor_type, action, purpose,
        resource_type, resource_id, consent_id, request_id, source_ip, user_agent, outcome,
        metadata_json, event_at, created_at
        FROM abdm_audit_events ORDER BY event_at ASC, created_at ASC, id ASC`);

    let previousEventHash = null;
    for (const row of result.rows) {
        let metadataJson = {};
        if (row.metadata_json != null && row.metadata_json !== '') {
            metadataJson = typeof row.metadata_json === 'string' ? JSON.parse(row.metadata_json) : row.metadata_json;
        }
        const body = {
            id: row.id,
            patientId: row.patient_id ?? null,
            actorUserId: row.actor_user_id ?? null,
            actorType: row.actor_type,
            action: row.action,
            purpose: row.purpose ?? null,
            resourceType: row.resource_type ?? null,
            resourceId: row.resource_id ?? null,
            consentId: row.consent_id ?? null,
            requestId: row.request_id ?? null,
            sourceIp: row.source_ip ?? null,
            userAgent: row.user_agent ?? null,
            outcome: row.outcome,
            metadataJson,
            eventAt: Number(row.event_at),
            createdAt: Number(row.created_at),
            previousEventHash,
        };
        const eventHash = createHmac('sha256', key).update(JSON.stringify(body)).digest('hex');
        await tx.execute({
            sql: 'UPDATE abdm_audit_events SET previous_event_hash = ?, event_hash = ? WHERE id = ?',
            args: [previousEventHash, eventHash, row.id],
        });
        previousEventHash = eventHash;
    }

    await tx.commit();
    console.log(JSON.stringify({ rowsBackfilled: result.rows.length, chainCreated: true }));
} catch (error) {
    await tx.rollback();
    throw error;
} finally {
    await client.close();
}
