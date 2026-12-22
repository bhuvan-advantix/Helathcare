import { createHmac } from 'node:crypto';
import { desc } from 'drizzle-orm';
import { db } from '@/db';
import { abdmAuditEvents } from '@/db/schema';

export type AbdmAuditAction = 'read' | 'create' | 'update' | 'export' | 'delete';
export type AbdmAuditOutcome = 'success' | 'failure' | 'denied';

export interface AbdmAuditInput {
    patientId?: string;
    actorUserId?: string;
    actorType: string;
    action: AbdmAuditAction;
    purpose?: string;
    resourceType?: string;
    resourceId?: string;
    consentId?: string;
    requestId?: string;
    sourceIp?: string;
    userAgent?: string;
    outcome?: AbdmAuditOutcome;
    metadata?: Record<string, unknown>;
}

function auditKey(): Buffer {
    const value = process.env.ABDM_AUDIT_HMAC_KEY;
    if (!value) throw new Error('ABDM_AUDIT_HMAC_KEY is required for tamper-evident audit logging.');
    const key = Buffer.from(value, /^[0-9a-f]{64}$/i.test(value) ? 'hex' : 'base64');
    if (key.length !== 32) throw new Error('ABDM_AUDIT_HMAC_KEY must decode to exactly 32 bytes.');
    return key;
}

export async function recordAbdmAuditEvent(input: AbdmAuditInput) {
    const now = new Date();
    const [previous] = await db.select({ eventHash: abdmAuditEvents.eventHash })
        .from(abdmAuditEvents).orderBy(desc(abdmAuditEvents.eventAt)).limit(1);
    const body = { ...input, metadata: input.metadata || {}, eventAt: now.toISOString(), previousEventHash: previous?.eventHash || null };
    const eventHash = createHmac('sha256', auditKey()).update(JSON.stringify(body)).digest('hex');
    const [event] = await db.insert(abdmAuditEvents).values({
        id: crypto.randomUUID(), patientId: input.patientId, actorUserId: input.actorUserId,
        actorType: input.actorType, action: input.action, purpose: input.purpose,
        resourceType: input.resourceType, resourceId: input.resourceId, consentId: input.consentId,
        requestId: input.requestId, sourceIp: input.sourceIp, userAgent: input.userAgent,
        outcome: input.outcome || 'success', metadataJson: input.metadata || {},
        previousEventHash: previous?.eventHash || undefined, eventHash, eventAt: now, createdAt: now,
    }).returning();
    return event;
}

export function verifyAuditEventHash(body: Record<string, unknown>, expectedHash: string): boolean {
    return createHmac('sha256', auditKey()).update(JSON.stringify(body)).digest('hex') === expectedHash;
}
