"use server";

import { getServerSession } from 'next-auth';
import { revalidatePath } from 'next/cache';
import { and, desc, eq } from 'drizzle-orm';
import { authOptions } from '@/lib/auth';
import { db } from '@/db';
import { abdmConsentArtifacts, abdmConsentRecords, abdmPractitioners, doctorPatientRelations, doctors, patients } from '@/db/schema';
import { getStaffSession } from '@/app/actions/staff';
import {
    createAbdmConsent,
    recordAbdmConsentArtifact,
    rejectAbdmConsent,
    revokeAbdmConsent,
} from '@/lib/abdm/database-workflows';
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';

const ALLOWED_CATEGORIES = new Set([
    'Patient', 'DiagnosticReport', 'Observation', 'MedicationRequest',
    'MedicationStatement', 'AllergyIntolerance', 'Encounter', 'DocumentReference',
]);

async function getPatientForSession() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role !== 'patient') return null;
    const [patient] = await db.select({ id: patients.id })
        .from(patients)
        .where(eq(patients.userId, session.user.id))
        .limit(1);
    return patient ? { patient, userId: session.user.id } : null;
}

function parseCategories(value: string[]) {
    const categories = [...new Set(value.map((item) => item.trim()).filter(Boolean))];
    if (!categories.length || categories.some((category) => !ALLOWED_CATEGORIES.has(category))) {
        throw new Error('Choose only supported health-data categories.');
    }
    return categories;
}

export async function getMyConsents() {
    const context = await getPatientForSession();
    if (!context) return { success: false as const, error: 'Patient session required.', data: [] };

    const rows = await db.select({
        id: abdmConsentRecords.id,
        purpose: abdmConsentRecords.purpose,
        dataCategories: abdmConsentRecords.dataCategories,
        requesterType: abdmConsentRecords.requesterType,
        requesterId: abdmConsentRecords.requesterId,
        status: abdmConsentRecords.status,
        requestedAt: abdmConsentRecords.requestedAt,
        grantedAt: abdmConsentRecords.grantedAt,
        expiresAt: abdmConsentRecords.expiresAt,
        revokedAt: abdmConsentRecords.revokedAt,
        artifactId: abdmConsentRecords.consentArtifactId,
    })
        .from(abdmConsentRecords)
        .where(eq(abdmConsentRecords.patientId, context.patient.id))
        .orderBy(desc(abdmConsentRecords.updatedAt));

    await recordClinicalAuditEvent({
        actorUserId: context.userId,
        actorType: 'patient',
        patientId: context.patient.id,
        action: 'read',
        resourceType: 'ConsentList',
        resourceId: context.patient.id,
    });

    return {
        success: true as const,
        data: rows.map((row) => ({
            ...row,
            requestedAt: row.requestedAt?.toISOString() ?? null,
            grantedAt: row.grantedAt?.toISOString() ?? null,
            expiresAt: row.expiresAt?.toISOString() ?? null,
            revokedAt: row.revokedAt?.toISOString() ?? null,
            dataCategories: Array.isArray(row.dataCategories) ? row.dataCategories : [],
        })),
    };
}

async function getRequesterForSession() {
    const session = await getServerSession(authOptions);
    if (session?.user?.id && session.user.role === 'doctor') {
        const [doctor] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, session.user.id)).limit(1);
        if (!doctor) return null;
        const [practitioner] = await db.select({ id: abdmPractitioners.id }).from(abdmPractitioners).where(eq(abdmPractitioners.doctorId, doctor.id)).limit(1);
        return { type: 'doctor', id: practitioner?.id ?? doctor.id, doctorId: doctor.id, actorUserId: session.user.id };
    }
    const staff = await getStaffSession();
    if (staff) return { type: 'hospital_staff', id: staff.id, actorUserId: undefined };
    return null;
}

export async function createProviderConsent(input: {
    patientId: string;
    purpose: string;
    dataCategories: string[];
    expiresAt?: string;
}) {
    const requester = await getRequesterForSession();
    if (!requester) return { success: false as const, error: 'Only an authenticated doctor or staff member can request consent.' };
    const [patient] = await db.select({ id: patients.id }).from(patients).where(eq(patients.id, input.patientId)).limit(1);
    if (!patient) return { success: false as const, error: 'Patient not found.' };
    if (requester.type === 'doctor' && requester.doctorId) {
        const [relation] = await db.select({ id: doctorPatientRelations.id })
            .from(doctorPatientRelations)
            .where(and(eq(doctorPatientRelations.doctorId, requester.doctorId), eq(doctorPatientRelations.patientId, patient.id)))
            .limit(1);
        if (!relation) return { success: false as const, error: 'This patient is not assigned to the requesting doctor.' };
    }
    const purpose = input.purpose.trim();
    if (!purpose) return { success: false as const, error: 'Purpose is required.' };
    try {
        const consent = await createAbdmConsent({
            patientId: patient.id,
            purpose,
            dataCategories: parseCategories(input.dataCategories),
            requesterType: requester.type,
            requesterId: requester.id,
            expiresAt: input.expiresAt ? new Date(`${input.expiresAt}T23:59:59.999Z`) : undefined,
        });
        await db.update(abdmConsentRecords).set({ updatedAt: new Date() }).where(eq(abdmConsentRecords.id, consent.id));
        revalidatePath('/dashboard/consent');
        return { success: true as const, id: consent.id };
    } catch (error) {
        return { success: false as const, error: error instanceof Error ? error.message : 'Unable to create consent request.' };
    }
}

export async function getProviderConsents(patientId: string) {
    const requester = await getRequesterForSession();
    if (!requester) return { success: false as const, error: 'Provider session required.', data: [] };
    const rows = await db.select({
        id: abdmConsentRecords.id,
        purpose: abdmConsentRecords.purpose,
        dataCategories: abdmConsentRecords.dataCategories,
        status: abdmConsentRecords.status,
        requestedAt: abdmConsentRecords.requestedAt,
        grantedAt: abdmConsentRecords.grantedAt,
        expiresAt: abdmConsentRecords.expiresAt,
    }).from(abdmConsentRecords).where(and(
        eq(abdmConsentRecords.patientId, patientId),
        eq(abdmConsentRecords.requesterType, requester.type),
        eq(abdmConsentRecords.requesterId, requester.id),
    )).orderBy(desc(abdmConsentRecords.updatedAt));
    await recordClinicalAuditEvent({
        actorUserId: requester.actorUserId,
        actorType: requester.type,
        patientId,
        action: 'read',
        resourceType: 'ConsentList',
        resourceId: patientId,
    });
    return { success: true as const, data: rows.map(row => ({
        ...row,
        dataCategories: Array.isArray(row.dataCategories) ? row.dataCategories : [],
        requestedAt: row.requestedAt?.toISOString() ?? null,
        grantedAt: row.grantedAt?.toISOString() ?? null,
        expiresAt: row.expiresAt?.toISOString() ?? null,
    })) };
}

async function getOwnedConsent(consentId: string) {
    const context = await getPatientForSession();
    if (!context) return null;
    const [consent] = await db.select().from(abdmConsentRecords).where(and(
        eq(abdmConsentRecords.id, consentId),
        eq(abdmConsentRecords.patientId, context.patient.id),
    )).limit(1);
    return consent ? { consent, ...context } : null;
}

export async function approveConsent(consentId: string) {
    const owned = await getOwnedConsent(consentId);
    if (!owned) return { success: false as const, error: 'Consent not found.' };
    if (owned.consent.status !== 'requested') return { success: false as const, error: 'Only requested consents can be approved.' };
    try {
        await recordAbdmConsentArtifact({
            consentId,
            artifactType: 'patient-consent',
            artifact: {
                consentId,
                patientId: owned.patient.id,
                purpose: owned.consent.purpose,
                dataCategories: owned.consent.dataCategories,
                approvedAt: new Date().toISOString(),
            },
            requesterType: owned.consent.requesterType,
            requesterId: owned.consent.requesterId ?? undefined,
            receiverType: 'patient',
            receiverId: owned.patient.id,
            validFrom: new Date(),
            validTo: owned.consent.expiresAt ?? undefined,
        });
        revalidatePath('/dashboard/consent');
        return { success: true as const };
    } catch (error) {
        return { success: false as const, error: error instanceof Error ? error.message : 'Unable to approve consent.' };
    }
}

export async function rejectConsent(consentId: string) {
    const owned = await getOwnedConsent(consentId);
    if (!owned) return { success: false as const, error: 'Consent not found.' };
    if (!['requested'].includes(owned.consent.status)) return { success: false as const, error: 'Only requested consents can be rejected.' };
    await rejectAbdmConsent(consentId, owned.userId);
    revalidatePath('/dashboard/consent');
    return { success: true as const };
}

export async function revokeConsent(consentId: string) {
    const owned = await getOwnedConsent(consentId);
    if (!owned) return { success: false as const, error: 'Consent not found.' };
    if (owned.consent.status !== 'granted') return { success: false as const, error: 'Only granted consents can be revoked.' };
    await revokeAbdmConsent(consentId, owned.userId);
    revalidatePath('/dashboard/consent');
    return { success: true as const };
}
