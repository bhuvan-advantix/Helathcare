import { createHmac } from 'node:crypto';
import { desc, isNotNull } from 'drizzle-orm';
import { db } from '@/db';
import { abdmAuditEvents } from '@/db/schema';

export type AbdmAuditAction =
    | 'read' | 'create' | 'update' | 'export' | 'delete'
    | 'sync_patient' | 'sync_lab_report' | 'sync_medication' | 'sync_consultation'
    | 'sync_practitioner' | 'sync_allergy' | 'sync_condition' | 'sync_vitals'
    | 'sync_appointment' | 'sync_lab_order';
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

interface AuditHashRecord {
    id: string;
    patientId: string | null;
    actorUserId: string | null;
    actorType: string;
    action: string;
    purpose: string | null;
    resourceType: string | null;
    resourceId: string | null;
    consentId: string | null;
    requestId: string | null;
    sourceIp: string | null;
    userAgent: string | null;
    outcome: string;
    metadataJson: unknown;
    eventAt: number;
    createdAt: number;
    previousEventHash: string | null;
}

function auditKey(): Buffer {
    const value = process.env.ABDM_AUDIT_HMAC_KEY;
    if (!value) throw new Error('ABDM_AUDIT_HMAC_KEY is required for tamper-evident audit logging.');
    const key = Buffer.from(value, /^[0-9a-f]{64}$/i.test(value) ? 'hex' : 'base64');
    if (key.length !== 32) throw new Error('ABDM_AUDIT_HMAC_KEY must decode to exactly 32 bytes.');
    return key;
}

export function calculateAuditEventHash(record: AuditHashRecord): string {
    const body = {
        id: record.id,
        patientId: record.patientId,
        actorUserId: record.actorUserId,
        actorType: record.actorType,
        action: record.action,
        purpose: record.purpose,
        resourceType: record.resourceType,
        resourceId: record.resourceId,
        consentId: record.consentId,
        requestId: record.requestId,
        sourceIp: record.sourceIp,
        userAgent: record.userAgent,
        outcome: record.outcome,
        metadataJson: record.metadataJson,
        eventAt: record.eventAt,
        createdAt: record.createdAt,
        previousEventHash: record.previousEventHash,
    };
    return createHmac('sha256', auditKey()).update(JSON.stringify(body)).digest('hex');
}

export async function recordAbdmAuditEvent(input: AbdmAuditInput) {
    return db.transaction(async (tx) => {
        const createdAt = new Date();
        const [previous] = await tx.select({ eventHash: abdmAuditEvents.eventHash, eventAt: abdmAuditEvents.eventAt })
            .from(abdmAuditEvents)
            .where(isNotNull(abdmAuditEvents.eventHash))
            .orderBy(desc(abdmAuditEvents.eventAt), desc(abdmAuditEvents.createdAt), desc(abdmAuditEvents.id))
            .limit(1);
        const eventAt = new Date(Math.max(createdAt.getTime(), Number(previous?.eventAt ?? 0) + 1));
        const id = crypto.randomUUID();
        const previousEventHash = previous?.eventHash || null;
        const metadataJson = input.metadata || {};
        const eventHash = calculateAuditEventHash({
            id,
            patientId: input.patientId ?? null,
            actorUserId: input.actorUserId ?? null,
            actorType: input.actorType,
            action: input.action,
            purpose: input.purpose ?? null,
            resourceType: input.resourceType ?? null,
            resourceId: input.resourceId ?? null,
            consentId: input.consentId ?? null,
            requestId: input.requestId ?? null,
            sourceIp: input.sourceIp ?? null,
            userAgent: input.userAgent ?? null,
            outcome: input.outcome || 'success',
            metadataJson,
            eventAt: eventAt.getTime(),
            createdAt: createdAt.getTime(),
            previousEventHash,
        });
        const [event] = await tx.insert(abdmAuditEvents).values({
            id, patientId: input.patientId, actorUserId: input.actorUserId,
            actorType: input.actorType, action: input.action, purpose: input.purpose,
            resourceType: input.resourceType, resourceId: input.resourceId, consentId: input.consentId,
            requestId: input.requestId, sourceIp: input.sourceIp, userAgent: input.userAgent,
            outcome: input.outcome || 'success', metadataJson,
            previousEventHash: previousEventHash || undefined, eventHash, eventAt, createdAt,
        }).returning();
        return event;
    });
}

/** Record routine clinical reads/writes without interrupting the clinical workflow if logging is unavailable. */
export async function recordClinicalAuditEvent(input: AbdmAuditInput) {
    try {
        return await recordAbdmAuditEvent(input);
    } catch (error) {
        console.error('[Clinical Audit] Event could not be recorded:', error instanceof Error ? error.message : 'unknown error');
        return null;
    }
}

export function verifyAuditEventHash(body: Record<string, unknown>, expectedHash: string): boolean {
    return createHmac('sha256', auditKey()).update(JSON.stringify(body)).digest('hex') === expectedHash;
}
