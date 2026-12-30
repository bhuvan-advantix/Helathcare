import crypto from 'crypto';
import { db } from '@/db';
import {
    fhirResourceRecords,
    fhirResourceHistory,
    fhirReferenceLinks,
    abdmResourceMetadata,
    abdmClinicalResources,
    abdmDocuments,
    abdmDocumentVersions,
    abdmPractitioners,
    abdmEncounters,
    abdmTerminologyMappings,
} from '@/db/schema';
import { and, desc, eq } from 'drizzle-orm';
import { validateFhirR4Resource } from '@/lib/interoperability/fhir-validation';
import { recordAbdmAuditEvent, type AbdmAuditAction } from '@/lib/abdm/audit';
import {
    mapFhirPatient,
    mapFhirPractitioner,
    mapFhirDiagnosticReport,
    mapFhirObservation,
    mapFhirMedicationRequest,
    mapFhirEncounter,
    mapFhirAllergyIntolerance,
    mapFhirCondition,
} from '@/lib/interoperability/mappers/fhir';
import { protectPatientPayload } from '@/lib/security/patient-payload';

function hashPayload(payload: unknown): string {
    return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function withMetaProfile<T extends Record<string, unknown>>(payload: T, profileUrl: string): T & { meta: { profile: string[] } } {
    return {
        ...payload,
        meta: { profile: [profileUrl] },
    };
}

function assertFhirPayload(payload: unknown, expectedType: string, expectedId: string) {
    const resource = payload as { resourceType?: unknown; id?: unknown };
    if (resource?.resourceType !== expectedType || resource?.id !== expectedId) {
        throw new Error(`Invalid ${expectedType} payload identity for ${expectedId}.`);
    }
    const validation = validateFhirR4Resource(payload);
    if (!validation.valid) {
        throw new Error(`FHIR R4 validation failed for ${expectedType}/${expectedId}: ${validation.issues.map(i => i.message).join('; ')}`);
    }
}

async function lookupTerminologyCoding(display: string): Promise<{ system?: string; code?: string; display: string }> {
    try {
        const [mapping] = await db
            .select({
                targetSystem: abdmTerminologyMappings.targetSystem,
                targetCode: abdmTerminologyMappings.targetCode,
                targetDisplay: abdmTerminologyMappings.targetDisplay,
            })
            .from(abdmTerminologyMappings)
            .where(eq(abdmTerminologyMappings.sourceCode, display))
            .limit(1);
        if (mapping) {
            return {
                system: mapping.targetSystem,
                code: mapping.targetCode,
                display: mapping.targetDisplay || display,
            };
        }
    } catch {
        // Fallback to display-only coding if lookup fails
    }
    return { display };
}

/** Keep the ABDM catalog row linked to the source record for every resource. */
async function insertAbdmClinicalResourceVersion(input: {
    resourceType: string;
    resourceId: string;
    patientId: string;
    profileUrl: string;
    sourceTable: string;
    sourceRecordId: string;
    payloadJson: unknown;
    payloadHash: string;
    effectiveAt: Date;
    now: Date;
}) {
    const existing = await db
        .select({
            resourceVersion: abdmClinicalResources.resourceVersion,
            payloadHash: abdmClinicalResources.payloadHash,
        })
        .from(abdmClinicalResources)
        .where(
            and(
                eq(abdmClinicalResources.resourceType, input.resourceType),
                eq(abdmClinicalResources.resourceId, input.resourceId)
            )
        )
        .orderBy(desc(abdmClinicalResources.resourceVersion))
        .limit(1);

    if (existing.length > 0 && existing[0].payloadHash === input.payloadHash) {
        return;
    }

    const nextVersion = existing.length > 0 ? existing[0].resourceVersion + 1 : 1;

    await db.insert(abdmClinicalResources).values({
        id: crypto.randomUUID(),
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        patientId: input.patientId,
        profileUrl: input.profileUrl,
        sourceTable: input.sourceTable,
        sourceRecordId: input.sourceRecordId,
        resourceVersion: nextVersion,
        payloadJson: await protectPatientPayload(input.patientId, input.payloadJson),
        payloadHash: input.payloadHash,
        effectiveAt: input.effectiveAt,
        lastUpdated: input.now,
        createdAt: input.now,
        updatedAt: input.now,
    }).onConflictDoNothing();
}

async function insertAbdmDocumentVersion(input: {
    documentId: string;
    storageUri: string;
    contentHash: string;
    mimeType: string;
    createdByUserId?: string | null;
    now: Date;
}) {
    const existing = await db
        .select({
            documentVersion: abdmDocumentVersions.documentVersion,
            contentHash: abdmDocumentVersions.contentHash,
        })
        .from(abdmDocumentVersions)
        .where(eq(abdmDocumentVersions.documentId, input.documentId))
        .orderBy(desc(abdmDocumentVersions.documentVersion))
        .limit(1);

    if (existing.length > 0 && existing[0].contentHash === input.contentHash) {
        return;
    }

    const nextVersion = existing.length > 0 ? existing[0].documentVersion + 1 : 1;

    await db.insert(abdmDocumentVersions).values({
        id: crypto.randomUUID(),
        documentId: input.documentId,
        documentVersion: nextVersion,
        storageUri: input.storageUri,
        contentHash: input.contentHash,
        mimeType: input.mimeType,
        status: 'current',
        createdByUserId: input.createdByUserId ?? null,
        createdAt: input.now,
    }).onConflictDoNothing();
}

async function ensureAbdmMetadata(input: {
    patientId?: string;
    resourceType: string;
    resourceId: string;
    profileUrl: string;
    sourceTable: string;
    sourceRecordId: string;
    payloadHash: string;
    now: Date;
}) {
    const metadataId = crypto.randomUUID();
    await db.insert(abdmResourceMetadata).values({
        id: metadataId,
        patientId: input.patientId ?? null,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        profileUrl: input.profileUrl,
        sourceTable: input.sourceTable,
        sourceRecordId: input.sourceRecordId,
        payloadHash: input.payloadHash,
        lastUpdated: input.now,
        createdAt: input.now,
        updatedAt: input.now,
    }).onConflictDoUpdate({
        target: [abdmResourceMetadata.resourceType, abdmResourceMetadata.resourceId],
        set: {
            patientId: input.patientId ?? null,
            profileUrl: input.profileUrl,
            sourceTable: input.sourceTable,
            sourceRecordId: input.sourceRecordId,
            payloadHash: input.payloadHash,
            lastUpdated: input.now,
            updatedAt: input.now,
        },
    });

    const [metadata] = await db.select({ id: abdmResourceMetadata.id })
        .from(abdmResourceMetadata)
        .where(and(
            eq(abdmResourceMetadata.resourceType, input.resourceType),
            eq(abdmResourceMetadata.resourceId, input.resourceId),
        ))
        .limit(1);
    return metadata?.id ?? metadataId;
}

const FHIR_PROFILE_BASE = 'https://nrces.in/ndhm/fhir/r4/StructureDefinition';

async function recordFhirHistoryAndLink(params: {
    recordId: string;
    resourceType: string;
    resourceId: string;
    payload: unknown;
    payloadHash: string;
    changedBy?: string;
    patientId?: string;
}) {
    const now = new Date();
    assertFhirPayload(params.payload, params.resourceType, params.resourceId);
    const existingRecords = await db.select({
        id: fhirResourceRecords.id,
        versionId: fhirResourceRecords.versionId,
        payloadHash: fhirResourceRecords.payloadHash,
    })
        .from(fhirResourceRecords)
        .where(and(
            eq(fhirResourceRecords.resourceType, params.resourceType),
            eq(fhirResourceRecords.resourceId, params.resourceId),
        ))
        .limit(100);
    const latest = existingRecords.reduce<typeof existingRecords[number] | undefined>((current, row) => {
        if (!current) return row;
        return Number(row.versionId) > Number(current.versionId) ? row : current;
    }, undefined);
    const currentVersion = latest ? Number(latest.versionId) || 1 : 1;
    const nextVersion = latest ? currentVersion + 1 : 1;
    const basePayload = stripFhirVersion(params.payload);
    const baseHash = hashPayload(basePayload);
    const historyRows = await db.select({ versionId: fhirResourceHistory.versionId })
        .from(fhirResourceHistory)
        .where(and(
            eq(fhirResourceHistory.resourceType, params.resourceType),
            eq(fhirResourceHistory.resourceId, params.resourceId),
            eq(fhirResourceHistory.versionId, String(currentVersion)),
        ))
        .limit(1);
    const isUnchanged = latest?.payloadHash === baseHash;
    const shouldCreateInitialHistory = !latest || historyRows.length === 0;
    if (latest && !isUnchanged) {
        await db.update(fhirResourceRecords).set({
            versionId: String(nextVersion),
            payloadJson: await protectPatientPayload(params.patientId, withFhirVersion(params.payload, nextVersion)),
            payloadHash: baseHash,
            lastUpdated: now,
            updatedAt: now,
        }).where(eq(fhirResourceRecords.id, latest.id));
    } else if (latest && shouldCreateInitialHistory) {
        await db.update(fhirResourceRecords).set({
            payloadJson: await protectPatientPayload(params.patientId, withFhirVersion(params.payload, currentVersion)),
            payloadHash: baseHash,
            updatedAt: now,
        }).where(eq(fhirResourceRecords.id, latest.id));
    }
    const resourceRecordId = latest?.id ?? params.recordId;
    const versionForHistory = latest && isUnchanged && !shouldCreateInitialHistory
        ? null
        : (latest && !isUnchanged ? nextVersion : currentVersion);

    if (versionForHistory !== null) {
        await db.insert(fhirResourceHistory).values({
            id: crypto.randomUUID(),
            resourceRecordId,
            resourceType: params.resourceType,
            resourceId: params.resourceId,
            versionId: String(versionForHistory),
            payloadJson: await protectPatientPayload(params.patientId, withFhirVersion(params.payload, versionForHistory)),
            payloadHash: baseHash,
            changedBy: params.changedBy ?? 'system',
            changeReason: versionForHistory === 1 ? 'initial_sync' : 'resource_update',
            changedAt: now,
        }).onConflictDoNothing();
    }

    if (params.patientId && params.resourceType !== 'Patient') {
        await db.insert(fhirReferenceLinks).values({
            id: crypto.randomUUID(),
            sourceResourceId: resourceRecordId,
            referencePath: 'subject.reference',
            targetResourceId: await resolveFhirTarget('Patient', params.patientId),
            referenceText: `Patient/${params.patientId}`,
            createdAt: now,
        }).onConflictDoUpdate({
            target: [fhirReferenceLinks.sourceResourceId, fhirReferenceLinks.referencePath, fhirReferenceLinks.referenceText],
            set: { targetResourceId: await resolveFhirTarget('Patient', params.patientId) },
        });
    }

    for (const reference of collectFhirReferences(params.payload)) {
        const [targetType, targetId] = reference.value.split('/');
        if (!targetType || !targetId) continue;
        const targetResourceId = await resolveFhirTarget(targetType, targetId);
        await db.insert(fhirReferenceLinks).values({
            id: crypto.randomUUID(),
            sourceResourceId: resourceRecordId,
            referencePath: reference.path,
            targetResourceId,
            referenceText: reference.value,
            createdAt: now,
        }).onConflictDoUpdate({
            target: [fhirReferenceLinks.sourceResourceId, fhirReferenceLinks.referencePath, fhirReferenceLinks.referenceText],
            set: { targetResourceId },
        });
    }
}

function stripFhirVersion(payload: unknown): unknown {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
    const record = payload as Record<string, unknown>;
    if (!record.meta || typeof record.meta !== 'object' || Array.isArray(record.meta)) return payload;
    const { versionId: _versionId, ...meta } = record.meta as Record<string, unknown>;
    return { ...record, meta };
}

function withFhirVersion(payload: unknown, version: number): unknown {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
    const record = payload as Record<string, unknown>;
    const meta = record.meta && typeof record.meta === 'object' && !Array.isArray(record.meta)
        ? record.meta as Record<string, unknown>
        : {};
    return { ...record, meta: { ...meta, versionId: String(version) } };
}

function collectFhirReferences(value: unknown, path = ''): Array<{ path: string; value: string }> {
    if (Array.isArray(value)) return value.flatMap((item, index) => collectFhirReferences(item, `${path}[${index}]`));
    if (!value || typeof value !== 'object') return [];
    const record = value as Record<string, unknown>;
    const found: Array<{ path: string; value: string }> = [];
    for (const [key, child] of Object.entries(record)) {
        const childPath = path ? `${path}.${key}` : key;
        if (key === 'reference' && typeof child === 'string' && /^[A-Za-z][A-Za-z0-9]*\/[A-Za-z0-9.-]+$/.test(child)) {
            found.push({ path: childPath, value: child });
        } else {
            found.push(...collectFhirReferences(child, childPath));
        }
    }
    return found;
}

async function resolveFhirTarget(resourceType: string, resourceId: string): Promise<string | null> {
    const rows = await db.select({ id: fhirResourceRecords.id, versionId: fhirResourceRecords.versionId })
        .from(fhirResourceRecords)
        .where(and(eq(fhirResourceRecords.resourceType, resourceType), eq(fhirResourceRecords.resourceId, resourceId)))
        .limit(100);
    return rows.reduce<typeof rows[number] | undefined>((current, row) => {
        if (!current) return row;
        return Number(row.versionId) > Number(current.versionId) ? row : current;
    }, undefined)?.id ?? null;
}

async function recordAuditEvent(params: {
    actorUserId?: string;
    actorType?: string;
    patientId?: string;
    action: AbdmAuditAction;
    resourceType: string;
    resourceId: string;
    outcome?: 'success' | 'failure';
}) {
    try {
        await recordAbdmAuditEvent({
            patientId: params.patientId,
            actorUserId: params.actorUserId,
            actorType: params.actorType ?? 'system',
            action: params.action,
            resourceType: params.resourceType,
            resourceId: params.resourceId,
            outcome: params.outcome ?? 'success',
            metadata: { source: 'abdm_sync' },
        });
    } catch (err) {
        console.error('[ABDM Sync] Audit log failed:', err);
    }
}

export async function syncPatientToAbdm(input: {
    patientId: string;
    userId: string;
    name: string;
    gender?: string | null;
    birthDate?: string | null;
}) {
    try {
        const now = new Date();
        const fhirPatient = mapFhirPatient({
            id: input.patientId,
            name: input.name,
            gender: input.gender || undefined,
            birthDate: input.birthDate || undefined,
        });
        const payloadHash = hashPayload(fhirPatient);

        const patientRecordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: patientRecordId,
            resourceType: 'Patient',
            resourceId: input.patientId,
            profileUrl: `${FHIR_PROFILE_BASE}/Patient`,
            sourceTable: 'patients',
            sourceRecordId: input.patientId,
            patientId: input.patientId,
            payloadJson: await protectPatientPayload(input.patientId, fhirPatient),
            payloadHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordFhirHistoryAndLink({
            recordId: patientRecordId,
            resourceType: 'Patient',
            resourceId: input.patientId,
            payload: fhirPatient,
            payloadHash,
            changedBy: input.userId,
            patientId: input.patientId,
        });

        await ensureAbdmMetadata({
            patientId: input.patientId,
            resourceType: 'Patient',
            resourceId: input.patientId,
            profileUrl: `${FHIR_PROFILE_BASE}/Patient`,
            sourceTable: 'patients',
            sourceRecordId: input.patientId,
            payloadHash,
            now,
        });

        await recordAuditEvent({
            actorUserId: input.userId,
            actorType: 'patient',
            patientId: input.patientId,
            action: 'sync_patient',
            resourceType: 'Patient',
            resourceId: input.patientId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncPatientToAbdm failed:', err);
    }
}

export async function syncLabReportToAbdm(input: {
    reportId: string;
    patientId: string;
    userId?: string;
    fileName: string;
    storageUri?: string;
    sourceMimeType?: string;
    fileSize?: number;
    reportDate?: string | null;
    testResults?: Array<{ category?: string; tests?: Array<{ name?: string; value?: string; unit?: string; referenceRange?: string }> }>;
}) {
    try {
        const now = new Date();
        const subject = { reference: `Patient/${input.patientId}` };
        const observationRefs: Array<{ reference: string; display?: string }> = [];

        if (Array.isArray(input.testResults)) {
            for (const cat of input.testResults) {
                for (const t of cat?.tests || []) {
                    if (!t?.name || !t?.value) continue;
                    const obsId = `${input.reportId}-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;
                    const numVal = parseFloat(String(t.value).replace(/[^0-9.-]/g, ''));
                    const obs = mapFhirObservation({
                        id: obsId,
                        subject,
                        code: { display: t.name },
                        value: isNaN(numVal) ? String(t.value) : numVal,
                        unit: t.unit || undefined,
                        effectiveDateTime: input.reportDate || undefined,
                        referenceRange: t.referenceRange || undefined,
                    });
                    const obsHash = hashPayload(obs);
                    const observationRecordId = crypto.randomUUID();

                    await db.insert(fhirResourceRecords).values({
                        id: observationRecordId,
                        resourceType: 'Observation',
                        resourceId: obsId,
                        profileUrl: `${FHIR_PROFILE_BASE}/Observation`,
                        sourceTable: 'lab_reports',
                        sourceRecordId: input.reportId,
                        patientId: input.patientId,
                        payloadJson: await protectPatientPayload(input.patientId, obs),
                        payloadHash: obsHash,
                        lastUpdated: now,
                        createdAt: now,
                        updatedAt: now,
                    }).onConflictDoNothing();

                    await recordFhirHistoryAndLink({
                        recordId: observationRecordId,
                        resourceType: 'Observation',
                        resourceId: obsId,
                        payload: obs,
                        payloadHash: obsHash,
                        changedBy: input.userId,
                        patientId: input.patientId,
                    });

                    await db.insert(abdmClinicalResources).values({
                        id: crypto.randomUUID(),
                        resourceType: 'Observation',
                        resourceId: obsId,
                        patientId: input.patientId,
                        profileUrl: `${FHIR_PROFILE_BASE}/Observation`,
                        sourceTable: 'lab_reports',
                        sourceRecordId: input.reportId,
                        payloadJson: await protectPatientPayload(input.patientId, obs),
                        payloadHash: obsHash,
                        effectiveAt: input.reportDate ? new Date(input.reportDate) : now,
                        lastUpdated: now,
                        createdAt: now,
                        updatedAt: now,
                    }).onConflictDoNothing();

                    observationRefs.push({ reference: `Observation/${obsId}`, display: t.name });
                }
            }
        }

        const diagReport = mapFhirDiagnosticReport({
            id: input.reportId,
            subject,
            code: { display: input.fileName },
            result: observationRefs.length > 0 ? observationRefs : undefined,
        });
        const diagHash = hashPayload(diagReport);
        assertFhirPayload(diagReport, 'DiagnosticReport', input.reportId);

        const diagnosticMetadataId = await ensureAbdmMetadata({
            patientId: input.patientId,
            resourceType: 'DiagnosticReport',
            resourceId: input.reportId,
            profileUrl: `${FHIR_PROFILE_BASE}/DiagnosticReportLab`,
            sourceTable: 'lab_reports',
            sourceRecordId: input.reportId,
            payloadHash: diagHash,
            now,
        });

        const diagRecordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: diagRecordId,
            resourceType: 'DiagnosticReport',
            resourceId: input.reportId,
            profileUrl: `${FHIR_PROFILE_BASE}/DiagnosticReportLab`,
            sourceTable: 'lab_reports',
            sourceRecordId: input.reportId,
            patientId: input.patientId,
            payloadJson: await protectPatientPayload(input.patientId, diagReport),
            payloadHash: diagHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordFhirHistoryAndLink({
            recordId: diagRecordId,
            resourceType: 'DiagnosticReport',
            resourceId: input.reportId,
            payload: diagReport,
            payloadHash: diagHash,
            changedBy: input.userId,
            patientId: input.patientId,
        });

        await db.insert(abdmClinicalResources).values({
            id: crypto.randomUUID(),
            resourceType: 'DiagnosticReport',
            resourceId: input.reportId,
            patientId: input.patientId,
            resourceMetadataId: diagnosticMetadataId,
            profileUrl: `${FHIR_PROFILE_BASE}/DiagnosticReportLab`,
            sourceTable: 'lab_reports',
            sourceRecordId: input.reportId,
            payloadJson: await protectPatientPayload(input.patientId, diagReport),
            payloadHash: diagHash,
            effectiveAt: input.reportDate ? new Date(input.reportDate) : now,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        const docId = crypto.randomUUID();
        const storageUri = input.storageUri || `lab_reports/${input.reportId}`;
        await db.insert(abdmDocuments).values({
            id: docId,
            patientId: input.patientId,
            resourceMetadataId: diagnosticMetadataId,
            documentType: 'DiagnosticReport',
            mimeType: input.sourceMimeType || 'application/pdf',
            storageUri,
            contentHash: diagHash,
            sizeBytes: input.fileSize ?? null,
            createdByUserId: input.userId ?? null,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await insertAbdmDocumentVersion({
            documentId: docId,
            storageUri,
            contentHash: diagHash,
            mimeType: input.sourceMimeType || 'application/pdf',
            createdByUserId: input.userId ?? null,
            now,
        });

        await recordAuditEvent({
            actorUserId: input.userId,
            patientId: input.patientId,
            action: 'sync_lab_report',
            resourceType: 'DiagnosticReport',
            resourceId: input.reportId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncLabReportToAbdm failed:', err);
    }
}

export async function syncMedicationToAbdm(input: {
    medicationId: string;
    patientId: string;
    userId?: string;
    name: string;
    dosage?: string | null;
    frequency?: string | null;
    status?: string | null;
}) {
    try {
        const now = new Date();
        const medReq = mapFhirMedicationRequest({
            id: input.medicationId,
            subject: { reference: `Patient/${input.patientId}` },
            medication: { display: input.name },
            status: input.status?.toLowerCase() === 'stopped' ? 'stopped' : 'active',
            dosageInstruction: (input.dosage || input.frequency)
                ? [{ text: [input.dosage, input.frequency].filter(Boolean).join(' ') }]
                : undefined,
        });
        const medHash = hashPayload(medReq);
        const medicationMetadataId = await ensureAbdmMetadata({
            patientId: input.patientId,
            resourceType: 'MedicationRequest',
            resourceId: input.medicationId,
            profileUrl: `${FHIR_PROFILE_BASE}/MedicationRequest`,
            sourceTable: 'medications',
            sourceRecordId: input.medicationId,
            payloadHash: medHash,
            now,
        });

        const medRecordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: medRecordId,
            resourceType: 'MedicationRequest',
            resourceId: input.medicationId,
            profileUrl: `${FHIR_PROFILE_BASE}/MedicationRequest`,
            sourceTable: 'medications',
            sourceRecordId: input.medicationId,
            patientId: input.patientId,
            payloadJson: await protectPatientPayload(input.patientId, medReq),
            payloadHash: medHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordFhirHistoryAndLink({
            recordId: medRecordId,
            resourceType: 'MedicationRequest',
            resourceId: input.medicationId,
            payload: medReq,
            payloadHash: medHash,
            changedBy: input.userId,
            patientId: input.patientId,
        });

        await db.insert(abdmClinicalResources).values({
            id: crypto.randomUUID(),
            resourceType: 'MedicationRequest',
            resourceId: input.medicationId,
            patientId: input.patientId,
            resourceMetadataId: medicationMetadataId,
            profileUrl: `${FHIR_PROFILE_BASE}/MedicationRequest`,
            sourceTable: 'medications',
            sourceRecordId: input.medicationId,
            payloadJson: await protectPatientPayload(input.patientId, medReq),
            payloadHash: medHash,
            effectiveAt: now,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordAuditEvent({
            actorUserId: input.userId,
            patientId: input.patientId,
            action: 'sync_medication',
            resourceType: 'MedicationRequest',
            resourceId: input.medicationId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncMedicationToAbdm failed:', err);
    }
}

export async function syncConsultationToAbdm(input: {
    prescriptionId: string;
    patientId: string;
    doctorId: string;
    userId?: string;
}) {
    try {
        const now = new Date();
        const encounter = mapFhirEncounter({
            id: input.prescriptionId,
            subject: { reference: `Patient/${input.patientId}` },
            practitioner: { reference: `Practitioner/${input.doctorId}` },
            classCode: 'AMB',
            status: 'finished',
            period: { start: now.toISOString() },
        });
        const encHash = hashPayload(encounter);
        const encounterMetadataId = await ensureAbdmMetadata({
            patientId: input.patientId,
            resourceType: 'Encounter',
            resourceId: input.prescriptionId,
            profileUrl: `${FHIR_PROFILE_BASE}/Encounter`,
            sourceTable: 'prescriptions',
            sourceRecordId: input.prescriptionId,
            payloadHash: encHash,
            now,
        });

        const encRecordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: encRecordId,
            resourceType: 'Encounter',
            resourceId: input.prescriptionId,
            profileUrl: `${FHIR_PROFILE_BASE}/Encounter`,
            sourceTable: 'prescriptions',
            sourceRecordId: input.prescriptionId,
            patientId: input.patientId,
            payloadJson: await protectPatientPayload(input.patientId, encounter),
            payloadHash: encHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordFhirHistoryAndLink({
            recordId: encRecordId,
            resourceType: 'Encounter',
            resourceId: input.prescriptionId,
            payload: encounter,
            payloadHash: encHash,
            changedBy: input.userId,
            patientId: input.patientId,
        });

        await db.insert(abdmEncounters).values({
            id: crypto.randomUUID(),
            patientId: input.patientId,
            sourceTable: 'prescriptions',
            sourceRecordId: input.prescriptionId,
            encounterClass: 'AMB',
            status: 'finished',
            periodStart: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await db.insert(abdmClinicalResources).values({
            id: crypto.randomUUID(),
            resourceType: 'Encounter',
            resourceId: input.prescriptionId,
            patientId: input.patientId,
            resourceMetadataId: encounterMetadataId,
            profileUrl: `${FHIR_PROFILE_BASE}/Encounter`,
            sourceTable: 'prescriptions',
            sourceRecordId: input.prescriptionId,
            payloadJson: await protectPatientPayload(input.patientId, encounter),
            payloadHash: encHash,
            effectiveAt: now,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordAuditEvent({
            actorUserId: input.userId,
            actorType: 'doctor',
            patientId: input.patientId,
            action: 'sync_consultation',
            resourceType: 'Encounter',
            resourceId: input.prescriptionId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncConsultationToAbdm failed:', err);
    }
}

export async function syncPractitionerToAbdm(input: {
    doctorId: string;
    userId: string;
    name: string;
    qualification?: string | null;
    specialization?: string | null;
    licenseNumber?: string | null;
}) {
    try {
        const now = new Date();
        const fhirPractitioner = mapFhirPractitioner({
            id: input.doctorId,
            name: input.name,
        });
        const payloadHash = hashPayload(fhirPractitioner);
        await ensureAbdmMetadata({
            resourceType: 'Practitioner',
            resourceId: input.doctorId,
            profileUrl: `${FHIR_PROFILE_BASE}/Practitioner`,
            sourceTable: 'doctors',
            sourceRecordId: input.doctorId,
            payloadHash,
            now,
        });

        const practRecordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: practRecordId,
            resourceType: 'Practitioner',
            resourceId: input.doctorId,
            profileUrl: `${FHIR_PROFILE_BASE}/Practitioner`,
            sourceTable: 'doctors',
            sourceRecordId: input.doctorId,
            payloadJson: await protectPatientPayload(null, fhirPractitioner),
            payloadHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordFhirHistoryAndLink({
            recordId: practRecordId,
            resourceType: 'Practitioner',
            resourceId: input.doctorId,
            payload: fhirPractitioner,
            payloadHash,
            changedBy: input.userId,
        });

        await db.insert(abdmPractitioners).values({
            id: crypto.randomUUID(),
            doctorId: input.doctorId,
            name: input.name,
            professionalRegistrationNumber: input.licenseNumber || null,
            qualification: input.qualification || null,
            specialization: input.specialization || null,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordAuditEvent({
            actorUserId: input.userId,
            actorType: 'doctor',
            action: 'sync_practitioner',
            resourceType: 'Practitioner',
            resourceId: input.doctorId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncPractitionerToAbdm failed:', err);
    }
}

export async function syncAllergyToAbdm(input: {
    allergyId: string;
    patientId: string;
    userId?: string;
    allergen: string;
    reaction?: string | null;
    severity?: string | null;
    status?: string | null;
}) {
    try {
        const now = new Date();
        const fhirAllergy = mapFhirAllergyIntolerance({
            id: input.allergyId,
            patient: { reference: `Patient/${input.patientId}` },
            code: { display: input.allergen },
            clinicalStatus: input.status?.toLowerCase() === 'inactive' ? 'inactive' : 'active',
            verificationStatus: 'confirmed',
            reaction: input.reaction ? [{ description: input.reaction, ...(input.severity ? { severity: input.severity.toLowerCase() } : {}) }] : undefined,
        });
        const payloadHash = hashPayload(fhirAllergy);
        const recordId = crypto.randomUUID();

        await db.insert(fhirResourceRecords).values({
            id: recordId,
            resourceType: 'AllergyIntolerance',
            resourceId: input.allergyId,
            profileUrl: `${FHIR_PROFILE_BASE}/AllergyIntolerance`,
            sourceTable: 'patient_allergies',
            sourceRecordId: input.allergyId,
            patientId: input.patientId,
            payloadJson: await protectPatientPayload(input.patientId, fhirAllergy),
            payloadHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordFhirHistoryAndLink({
            recordId,
            resourceType: 'AllergyIntolerance',
            resourceId: input.allergyId,
            payload: fhirAllergy,
            payloadHash,
            changedBy: input.userId,
            patientId: input.patientId,
        });

        await db.insert(abdmClinicalResources).values({
            id: crypto.randomUUID(),
            resourceType: 'AllergyIntolerance',
            resourceId: input.allergyId,
            patientId: input.patientId,
            profileUrl: `${FHIR_PROFILE_BASE}/AllergyIntolerance`,
            sourceTable: 'patient_allergies',
            sourceRecordId: input.allergyId,
            payloadJson: await protectPatientPayload(input.patientId, fhirAllergy),
            payloadHash,
            effectiveAt: now,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordAuditEvent({
            actorUserId: input.userId,
            patientId: input.patientId,
            action: 'sync_allergy',
            resourceType: 'AllergyIntolerance',
            resourceId: input.allergyId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncAllergyToAbdm failed:', err);
    }
}

export async function syncConditionToAbdm(input: {
    conditionId: string;
    patientId: string;
    userId?: string;
    name: string;
    status?: string | null;
}) {
    try {
        const now = new Date();
        const fhirCondition = mapFhirCondition({
            id: input.conditionId,
            subject: { reference: `Patient/${input.patientId}` },
            code: { display: input.name },
            clinicalStatus: { code: input.status?.toLowerCase() === 'resolved' ? 'resolved' : 'active' },
            verificationStatus: { code: 'confirmed' },
        });
        const payloadHash = hashPayload(fhirCondition);

        const recordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: recordId,
            resourceType: 'Condition',
            resourceId: input.conditionId,
            profileUrl: `${FHIR_PROFILE_BASE}/Condition`,
            sourceTable: 'patient_conditions',
            sourceRecordId: input.conditionId,
            patientId: input.patientId,
            payloadJson: await protectPatientPayload(input.patientId, fhirCondition),
            payloadHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordFhirHistoryAndLink({
            recordId,
            resourceType: 'Condition',
            resourceId: input.conditionId,
            payload: fhirCondition,
            payloadHash,
            changedBy: input.userId,
            patientId: input.patientId,
        });

        await db.insert(abdmClinicalResources).values({
            id: crypto.randomUUID(),
            resourceType: 'Condition',
            resourceId: input.conditionId,
            patientId: input.patientId,
            profileUrl: `${FHIR_PROFILE_BASE}/Condition`,
            sourceTable: 'patient_conditions',
            sourceRecordId: input.conditionId,
            payloadJson: await protectPatientPayload(input.patientId, fhirCondition),
            payloadHash,
            effectiveAt: now,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordAuditEvent({
            actorUserId: input.userId,
            patientId: input.patientId,
            action: 'sync_condition',
            resourceType: 'Condition',
            resourceId: input.conditionId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncConditionToAbdm failed:', err);
    }
}

export async function syncVitalsToAbdm(input: {
    vitalId: string;
    patientId: string;
    userId?: string;
    bpSystolic?: number | null;
    bpDiastolic?: number | null;
    pulse?: number | null;
    temperature?: number | null;
    spo2?: number | null;
    weight?: number | null;
    height?: number | null;
}) {
    try {
        const now = new Date();
        const subject = { reference: `Patient/${input.patientId}` };
        const metrics: Array<{ key: string; label: string; value: number | string | null | undefined; unit: string }> = [
            { key: 'bp', label: 'Blood Pressure', value: (input.bpSystolic && input.bpDiastolic) ? `${input.bpSystolic}/${input.bpDiastolic}` : null, unit: 'mmHg' },
            { key: 'pulse', label: 'Heart Rate', value: input.pulse, unit: 'bpm' },
            { key: 'temp', label: 'Body Temperature', value: input.temperature, unit: 'C' },
            { key: 'spo2', label: 'Oxygen Saturation', value: input.spo2, unit: '%' },
            { key: 'weight', label: 'Body Weight', value: input.weight, unit: 'kg' },
            { key: 'height', label: 'Body Height', value: input.height, unit: 'cm' },
        ];

        for (const m of metrics) {
            if (m.value === null || m.value === undefined) continue;
            const obsId = `${input.vitalId}-${m.key}`;
            const obs = mapFhirObservation({
                id: obsId,
                subject,
                code: { display: m.label },
                value: m.value,
                unit: m.unit,
                effectiveDateTime: now.toISOString(),
            });
            const payloadHash = hashPayload(obs);

            const recordId = crypto.randomUUID();
            await db.insert(fhirResourceRecords).values({
                id: recordId,
                resourceType: 'Observation',
                resourceId: obsId,
                profileUrl: `${FHIR_PROFILE_BASE}/ObservationVitalSigns`,
                sourceTable: 'patient_vitals',
                sourceRecordId: input.vitalId,
                patientId: input.patientId,
                payloadJson: await protectPatientPayload(input.patientId, obs),
                payloadHash,
                lastUpdated: now,
                createdAt: now,
                updatedAt: now,
            }).onConflictDoNothing();

            await recordFhirHistoryAndLink({
                recordId,
                resourceType: 'Observation',
                resourceId: obsId,
                payload: obs,
                payloadHash,
                changedBy: input.userId,
                patientId: input.patientId,
            });

            await db.insert(abdmClinicalResources).values({
                id: crypto.randomUUID(),
                resourceType: 'Observation',
                resourceId: obsId,
                patientId: input.patientId,
                profileUrl: `${FHIR_PROFILE_BASE}/ObservationVitalSigns`,
                sourceTable: 'patient_vitals',
                sourceRecordId: input.vitalId,
                payloadJson: await protectPatientPayload(input.patientId, obs),
                payloadHash,
                effectiveAt: now,
                lastUpdated: now,
                createdAt: now,
                updatedAt: now,
            }).onConflictDoNothing();
        }

        await recordAuditEvent({
            actorUserId: input.userId,
            actorType: 'staff',
            patientId: input.patientId,
            action: 'sync_vitals',
            resourceType: 'Observation',
            resourceId: input.vitalId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncVitalsToAbdm failed:', err);
    }
}

export async function syncAppointmentToAbdm(input: {
    appointmentId: string;
    patientId: string;
    doctorId?: string | null;
    userId?: string;
    eventDate?: string | null;
    status?: string | null;
    title?: string | null;
}) {
    try {
        const now = new Date();
        const encounter = mapFhirEncounter({
            id: input.appointmentId,
            subject: { reference: `Patient/${input.patientId}` },
            practitioner: input.doctorId ? { reference: `Practitioner/${input.doctorId}` } : undefined,
            classCode: 'AMB',
            status: input.status === 'completed' ? 'finished' : input.status === 'cancelled' ? 'cancelled' : 'planned',
            period: input.eventDate ? { start: input.eventDate } : undefined,
        });
        const payloadHash = hashPayload(encounter);

        const recordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: recordId,
            resourceType: 'Encounter',
            resourceId: input.appointmentId,
            profileUrl: `${FHIR_PROFILE_BASE}/Encounter`,
            sourceTable: 'timeline_events',
            sourceRecordId: input.appointmentId,
            patientId: input.patientId,
            payloadJson: await protectPatientPayload(input.patientId, encounter),
            payloadHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordFhirHistoryAndLink({
            recordId,
            resourceType: 'Encounter',
            resourceId: input.appointmentId,
            payload: encounter,
            payloadHash,
            changedBy: input.userId,
            patientId: input.patientId,
        });

        await db.insert(abdmEncounters).values({
            id: crypto.randomUUID(),
            patientId: input.patientId,
            sourceTable: 'timeline_events',
            sourceRecordId: input.appointmentId,
            encounterClass: 'AMB',
            status: input.status === 'completed' ? 'finished' : input.status === 'cancelled' ? 'cancelled' : 'planned',
            periodStart: input.eventDate ? new Date(input.eventDate) : now,
            reasonDisplay: input.title || null,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordAuditEvent({
            actorUserId: input.userId,
            patientId: input.patientId,
            action: 'sync_appointment',
            resourceType: 'Encounter',
            resourceId: input.appointmentId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncAppointmentToAbdm failed:', err);
    }
}

export async function syncLabOrderToAbdm(input: {
    orderId: string;
    patientId: string;
    userId?: string;
    testName: string;
    status?: string | null;
}) {
    try {
        const now = new Date();
        const payload = {
            resourceType: 'ServiceRequest',
            id: input.orderId,
            status: input.status === 'completed' ? 'completed' : 'active',
            intent: 'order',
            code: { coding: [{ display: input.testName }] },
            subject: { reference: `Patient/${input.patientId}` },
        };
        const payloadHash = hashPayload(payload);

        const recordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: recordId,
            resourceType: 'ServiceRequest',
            resourceId: input.orderId,
            profileUrl: `${FHIR_PROFILE_BASE}/ServiceRequest`,
            sourceTable: 'lab_orders',
            sourceRecordId: input.orderId,
            patientId: input.patientId,
            payloadJson: await protectPatientPayload(input.patientId, payload),
            payloadHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordFhirHistoryAndLink({
            recordId,
            resourceType: 'ServiceRequest',
            resourceId: input.orderId,
            payload,
            payloadHash,
            changedBy: input.userId,
            patientId: input.patientId,
        });

        await db.insert(abdmClinicalResources).values({
            id: crypto.randomUUID(),
            resourceType: 'ServiceRequest',
            resourceId: input.orderId,
            patientId: input.patientId,
            profileUrl: `${FHIR_PROFILE_BASE}/ServiceRequest`,
            sourceTable: 'lab_orders',
            sourceRecordId: input.orderId,
            payloadJson: await protectPatientPayload(input.patientId, payload),
            payloadHash,
            effectiveAt: now,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await recordAuditEvent({
            actorUserId: input.userId,
            patientId: input.patientId,
            action: 'sync_lab_order',
            resourceType: 'ServiceRequest',
            resourceId: input.orderId,
        });
    } catch (err) {
        console.error('[ABDM Sync] syncLabOrderToAbdm failed:', err);
    }
}
