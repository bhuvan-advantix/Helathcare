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
    abdmAuditEvents,
} from '@/db/schema';
import {
    mapFhirPatient,
    mapFhirPractitioner,
    mapFhirDiagnosticReport,
    mapFhirObservation,
    mapFhirMedicationRequest,
    mapFhirEncounter,
} from '@/lib/interoperability/mappers/fhir';

function hashPayload(payload: unknown): string {
    return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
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
    await db.insert(fhirResourceHistory).values({
        id: crypto.randomUUID(),
        resourceRecordId: params.recordId,
        resourceType: params.resourceType,
        resourceId: params.resourceId,
        versionId: '1',
        payloadJson: params.payload,
        payloadHash: params.payloadHash,
        changedBy: params.changedBy ?? 'system',
        changeReason: 'initial_sync',
        changedAt: now,
    }).onConflictDoNothing();

    if (params.patientId && params.resourceType !== 'Patient') {
        await db.insert(fhirReferenceLinks).values({
            id: crypto.randomUUID(),
            sourceResourceId: params.recordId,
            referencePath: 'subject.reference',
            referenceText: `Patient/${params.patientId}`,
            createdAt: now,
        }).onConflictDoNothing();
    }
}

async function recordAuditEvent(params: {
    actorUserId?: string;
    actorType?: string;
    patientId?: string;
    action: string;
    resourceType: string;
    resourceId: string;
    outcome?: 'success' | 'failure';
}) {
    try {
        const now = new Date();
        await db.insert(abdmAuditEvents).values({
            id: crypto.randomUUID(),
            patientId: params.patientId ?? null,
            actorUserId: params.actorUserId ?? null,
            actorType: params.actorType ?? 'system',
            action: params.action,
            resourceType: params.resourceType,
            resourceId: params.resourceId,
            outcome: params.outcome ?? 'success',
            eventAt: now,
            createdAt: now,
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
            payloadJson: fhirPatient,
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
        });

        await db.insert(abdmResourceMetadata).values({
            id: crypto.randomUUID(),
            patientId: input.patientId,
            resourceType: 'Patient',
            resourceId: input.patientId,
            profileUrl: `${FHIR_PROFILE_BASE}/Patient`,
            sourceTable: 'patients',
            sourceRecordId: input.patientId,
            payloadHash,
            lastUpdated: now,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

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

                    await db.insert(fhirResourceRecords).values({
                        id: crypto.randomUUID(),
                        resourceType: 'Observation',
                        resourceId: obsId,
                        profileUrl: `${FHIR_PROFILE_BASE}/Observation`,
                        sourceTable: 'lab_reports',
                        sourceRecordId: input.reportId,
                        patientId: input.patientId,
                        payloadJson: obs,
                        payloadHash: obsHash,
                        lastUpdated: now,
                        createdAt: now,
                        updatedAt: now,
                    }).onConflictDoNothing();

                    await db.insert(abdmClinicalResources).values({
                        id: crypto.randomUUID(),
                        resourceType: 'Observation',
                        resourceId: obsId,
                        patientId: input.patientId,
                        profileUrl: `${FHIR_PROFILE_BASE}/Observation`,
                        sourceTable: 'lab_reports',
                        sourceRecordId: input.reportId,
                        payloadJson: obs,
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

        const diagRecordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: diagRecordId,
            resourceType: 'DiagnosticReport',
            resourceId: input.reportId,
            profileUrl: `${FHIR_PROFILE_BASE}/DiagnosticReportLab`,
            sourceTable: 'lab_reports',
            sourceRecordId: input.reportId,
            patientId: input.patientId,
            payloadJson: diagReport,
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

        const docId = crypto.randomUUID();
        const storageUri = input.storageUri || `lab_reports/${input.reportId}`;
        await db.insert(abdmDocuments).values({
            id: docId,
            patientId: input.patientId,
            documentType: 'DiagnosticReport',
            mimeType: 'application/pdf',
            storageUri,
            contentHash: diagHash,
            createdByUserId: input.userId ?? null,
            createdAt: now,
            updatedAt: now,
        }).onConflictDoNothing();

        await db.insert(abdmDocumentVersions).values({
            id: crypto.randomUUID(),
            documentId: docId,
            documentVersion: 1,
            storageUri,
            contentHash: diagHash,
            mimeType: 'application/pdf',
            status: 'current',
            createdByUserId: input.userId ?? null,
            createdAt: now,
        }).onConflictDoNothing();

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

        const medRecordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: medRecordId,
            resourceType: 'MedicationRequest',
            resourceId: input.medicationId,
            profileUrl: `${FHIR_PROFILE_BASE}/MedicationRequest`,
            sourceTable: 'medications',
            sourceRecordId: input.medicationId,
            patientId: input.patientId,
            payloadJson: medReq,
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
            profileUrl: `${FHIR_PROFILE_BASE}/MedicationRequest`,
            sourceTable: 'medications',
            sourceRecordId: input.medicationId,
            payloadJson: medReq,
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

        const encRecordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: encRecordId,
            resourceType: 'Encounter',
            resourceId: input.prescriptionId,
            profileUrl: `${FHIR_PROFILE_BASE}/Encounter`,
            sourceTable: 'prescriptions',
            sourceRecordId: input.prescriptionId,
            patientId: input.patientId,
            payloadJson: encounter,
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

        const practRecordId = crypto.randomUUID();
        await db.insert(fhirResourceRecords).values({
            id: practRecordId,
            resourceType: 'Practitioner',
            resourceId: input.doctorId,
            profileUrl: `${FHIR_PROFILE_BASE}/Practitioner`,
            sourceTable: 'doctors',
            sourceRecordId: input.doctorId,
            payloadJson: fhirPractitioner,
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
