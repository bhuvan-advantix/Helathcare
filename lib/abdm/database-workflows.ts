import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import {
    abdmConsentArtifacts,
    abdmConsentRecords,
    abdmExchangeTransactions,
    abdmTerminologyMappings,
} from '@/db/schema';
import { hashAbdmPayload } from './identifier-security';
import { recordAbdmAuditEvent } from './audit';

export async function createAbdmConsent(input: {
    patientId: string;
    purpose: string;
    dataCategories: string[];
    requesterType: string;
    requesterId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    expiresAt?: Date;
}) {
    const now = new Date();
    const [consent] = await db.insert(abdmConsentRecords).values({
        id: crypto.randomUUID(),
        patientId: input.patientId,
        purpose: input.purpose,
        dataCategories: input.dataCategories,
        dateFrom: input.dateFrom,
        dateTo: input.dateTo,
        requestedAt: now,
        expiresAt: input.expiresAt,
        status: 'requested',
        requesterType: input.requesterType,
        requesterId: input.requesterId,
        createdAt: now,
        updatedAt: now,
    }).returning();
    await recordAbdmAuditEvent({
        patientId: input.patientId,
        actorType: 'patient',
        action: 'create',
        purpose: input.purpose,
        resourceType: 'Consent',
        resourceId: consent.id,
        consentId: consent.id,
    });
    return consent;
}

export async function recordAbdmConsentArtifact(input: {
    consentId: string;
    artifactType: string;
    artifact: unknown;
    requesterType: string;
    requesterId?: string;
    receiverType: string;
    receiverId?: string;
    validFrom?: Date;
    validTo?: Date;
}) {
    const now = new Date();
    const artifactHash = hashAbdmPayload(input.artifact);
    const [existing] = await db.select({ version: abdmConsentArtifacts.artifactVersion })
        .from(abdmConsentArtifacts)
        .where(eq(abdmConsentArtifacts.consentRecordId, input.consentId))
        .orderBy(desc(abdmConsentArtifacts.artifactVersion))
        .limit(1);
    const version = (existing?.version ?? 0) + 1;
    const [artifact] = await db.insert(abdmConsentArtifacts).values({
        id: crypto.randomUUID(),
        consentRecordId: input.consentId,
        artifactType: input.artifactType,
        artifactVersion: version,
        artifactJson: input.artifact,
        artifactHash,
        requesterType: input.requesterType,
        requesterId: input.requesterId,
        receiverType: input.receiverType,
        receiverId: input.receiverId,
        issuedAt: now,
        validFrom: input.validFrom,
        validTo: input.validTo,
        createdAt: now,
    }).returning();

    await db.update(abdmConsentRecords).set({
        consentArtifactId: artifact.id,
        status: 'granted',
        grantedAt: now,
        updatedAt: now,
    }).where(eq(abdmConsentRecords.id, input.consentId));
    await recordAbdmAuditEvent({
        patientId: input.receiverId,
        actorType: input.receiverType,
        action: 'update',
        resourceType: 'ConsentArtifact',
        resourceId: artifact.id,
        consentId: input.consentId,
    });
    return artifact;
}

export async function rejectAbdmConsent(consentId: string, actorUserId?: string) {
    const now = new Date();
    const [consent] = await db.update(abdmConsentRecords)
        .set({ status: 'rejected', updatedAt: now })
        .where(eq(abdmConsentRecords.id, consentId))
        .returning({ id: abdmConsentRecords.id, patientId: abdmConsentRecords.patientId });
    if (consent) {
        await recordAbdmAuditEvent({
            patientId: consent.patientId,
            actorUserId,
            actorType: 'patient',
            action: 'update',
            resourceType: 'Consent',
            resourceId: consentId,
            consentId,
        });
    }
    return consent;
}

export async function revokeAbdmConsent(consentId: string, actorUserId?: string) {
    const now = new Date();
    await db.update(abdmConsentRecords).set({ revokedAt: now, status: 'revoked', updatedAt: now })
        .where(eq(abdmConsentRecords.id, consentId));
    await db.update(abdmConsentArtifacts).set({ revokedAt: now })
        .where(eq(abdmConsentArtifacts.consentRecordId, consentId));
    return recordAbdmAuditEvent({ actorUserId, actorType: 'application', action: 'update', resourceType: 'Consent', resourceId: consentId });
}

export async function createAbdmExchangeTransaction(input: {
    patientId?: string;
    consentId?: string;
    direction: string;
    transactionType: string;
    requestId: string;
    bundleId?: string;
    payload?: unknown;
}) {
    const now = new Date();
    const [transaction] = await db.insert(abdmExchangeTransactions).values({
        id: crypto.randomUUID(),
        patientId: input.patientId,
        consentId: input.consentId,
        direction: input.direction,
        transactionType: input.transactionType,
        requestId: input.requestId,
        bundleId: input.bundleId,
        status: 'queued',
        payloadHash: input.payload === undefined ? undefined : hashAbdmPayload(input.payload),
        requestedAt: now,
        createdAt: now,
        updatedAt: now,
    }).returning();
    return transaction;
}

export async function updateAbdmExchangeTransaction(requestId: string, update: {
    status: string;
    responseCode?: string;
    errorCode?: string;
    errorMessage?: string;
    bundleId?: string;
}) {
    const now = new Date();
    return db.update(abdmExchangeTransactions).set({
        status: update.status,
        responseCode: update.responseCode,
        errorCode: update.errorCode,
        errorMessage: update.errorMessage,
        bundleId: update.bundleId,
        completedAt: ['completed', 'failed'].includes(update.status) ? now : undefined,
        updatedAt: now,
    }).where(eq(abdmExchangeTransactions.requestId, requestId));
}

export async function upsertAbdmTerminologyMapping(input: {
    sourceSystem: string;
    sourceCode: string;
    targetSystem: string;
    targetCode: string;
    targetDisplay?: string;
    terminologyVersion?: string;
    isActive?: boolean;
}) {
    const now = new Date();
    const [mapping] = await db.insert(abdmTerminologyMappings).values({
        id: crypto.randomUUID(),
        sourceSystem: input.sourceSystem,
        sourceCode: input.sourceCode,
        targetSystem: input.targetSystem,
        targetCode: input.targetCode,
        targetDisplay: input.targetDisplay,
        terminologyVersion: input.terminologyVersion,
        isActive: input.isActive ?? true,
        createdAt: now,
        updatedAt: now,
    }).onConflictDoUpdate({
        target: [
            abdmTerminologyMappings.sourceSystem,
            abdmTerminologyMappings.sourceCode,
            abdmTerminologyMappings.targetSystem,
            abdmTerminologyMappings.targetCode,
            abdmTerminologyMappings.terminologyVersion,
        ],
        set: { targetDisplay: input.targetDisplay, isActive: input.isActive ?? true, updatedAt: now },
    }).returning();
    return mapping;
}
