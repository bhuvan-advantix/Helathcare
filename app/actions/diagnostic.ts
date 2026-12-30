'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/db';
import { doctors, patients, patientDiagnostics, doctorPatientRelations, users } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { v4 as uuidv4 } from 'uuid';
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';
import { getAssignedDoctorId } from '@/lib/security/patient-access';

export interface DiagnosticNodeInput {
    id: string;
    title: string;
    description: string;
    type: string;
    date?: string;
    connections: string[];
    parameters: { name: string; value: string; unit: string; status?: string }[];
    x: number;
    y: number;
}

export interface SaveDiagnosticInput {
    conditionName: string;
    conditionStatus: 'source_transcribed' | 'improving' | 'stable' | 'worsening';
    nodes: DiagnosticNodeInput[];
    clinicalNotes: string;
    treatmentPlan: string;
    existingId?: string; // if editing
}

async function doctorCanAccessPatient(userId: string, patientId: string) {
    const [doctor] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, userId)).limit(1);
    if (!doctor) return null;
    const [relation] = await db.select({ id: doctorPatientRelations.id })
        .from(doctorPatientRelations)
        .where(and(eq(doctorPatientRelations.doctorId, doctor.id), eq(doctorPatientRelations.patientId, patientId)))
        .limit(1);
    return relation ? doctor.id : null;
}

export async function saveDiagnostic(patientId: string, input: SaveDiagnosticInput) {
    const session = await getServerSession(authOptions);
    if (!session?.user) return { success: false, error: 'Unauthorized' };

    // Get doctor record from the logged-in doctor user
    const [doctorRecord] = await db
        .select()
        .from(doctors)
        .where(eq(doctors.userId, session.user.id))
        .limit(1);

    if (!doctorRecord || !await doctorCanAccessPatient(session.user.id, patientId)) {
        return { success: false, error: 'Unauthorized' };
    }

    const now = new Date();
    const nodesWithDate = input.nodes.map(n => ({ ...n, date: n.date ?? now.toISOString() }));
    let diagnosticId = input.existingId;

    if (input.existingId) {
        // Update existing
        await db
            .update(patientDiagnostics)
            .set({
                conditionName: input.conditionName.trim(),
                conditionStatus: input.conditionStatus,
                nodes: nodesWithDate,
                clinicalNotes: input.clinicalNotes.trim() || null,
                treatmentPlan: input.treatmentPlan.trim() || null,
                updatedAt: now,
            })
            .where(and(
                eq(patientDiagnostics.id, input.existingId),
                eq(patientDiagnostics.patientId, patientId),
                eq(patientDiagnostics.doctorId, doctorRecord.id),
            ));
    } else {
        // Insert new
        diagnosticId = uuidv4();
        await db.insert(patientDiagnostics).values({
            id: diagnosticId,
            patientId,
            doctorId: doctorRecord.id,
            conditionName: input.conditionName.trim(),
            conditionStatus: input.conditionStatus,
            nodes: nodesWithDate,
            clinicalNotes: input.clinicalNotes.trim() || null,
            treatmentPlan: input.treatmentPlan.trim() || null,
            createdAt: now,
            updatedAt: now,
        });
    }

    await recordClinicalAuditEvent({
        actorUserId: session.user.id,
        actorType: session.user.role,
        patientId,
        action: input.existingId ? 'update' : 'create',
        resourceType: 'PatientDiagnostic',
        resourceId: diagnosticId,
    });

    revalidatePath('/diagnostic');
    revalidatePath('/dashboard');
    return { success: true };
}

export async function getDiagnosticsForPatient(patientId: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user) return [];
    if (session.user.role === 'patient') {
        const [patient] = await db.select({ id: patients.id }).from(patients)
            .where(and(eq(patients.id, patientId), eq(patients.userId, session.user.id))).limit(1);
        if (!patient) return [];
    } else if (session.user.role === 'doctor') {
        if (!await doctorCanAccessPatient(session.user.id, patientId)) return [];
    } else {
        return [];
    }

    const rows = await db
        .select()
        .from(patientDiagnostics)
        .where(eq(patientDiagnostics.patientId, patientId));

    await recordClinicalAuditEvent({
        actorUserId: session.user.id,
        actorType: session.user.role,
        patientId,
        action: 'read',
        resourceType: 'PatientDiagnostic',
        resourceId: patientId,
    });

    return rows.map(r => ({
        id: r.id,
        conditionName: r.conditionName,
        conditionStatus: r.conditionStatus ?? 'stable',
        nodes: (r.nodes as any[]) ?? [],
        clinicalNotes: r.clinicalNotes ?? '',
        treatmentPlan: r.treatmentPlan ?? '',
        createdAt: r.createdAt?.toISOString() ?? null,
        updatedAt: r.updatedAt?.toISOString() ?? null,
        doctorId: r.doctorId ?? null,
    }));
}

export async function deleteDiagnostic(diagnosticId: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user) return { success: false, error: 'Unauthorized' };

    if (session.user.role !== 'doctor') return { success: false, error: 'Unauthorized' };
    const [doctor] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, session.user.id)).limit(1);
    if (!doctor) return { success: false, error: 'Unauthorized' };
    const [existing] = await db.select({ patientId: patientDiagnostics.patientId })
        .from(patientDiagnostics)
        .where(and(eq(patientDiagnostics.id, diagnosticId), eq(patientDiagnostics.doctorId, doctor.id)))
        .limit(1);
    if (!existing || !await getAssignedDoctorId(session.user.id, existing.patientId)) {
        return { success: false, error: 'Unauthorized' };
    }
    const deleted = await db.delete(patientDiagnostics).where(and(
        eq(patientDiagnostics.id, diagnosticId),
        eq(patientDiagnostics.doctorId, doctor.id),
    )).returning({ id: patientDiagnostics.id, patientId: patientDiagnostics.patientId });
    if (deleted[0]) await recordClinicalAuditEvent({
        actorUserId: session.user.id,
        actorType: session.user.role,
        patientId: deleted[0].patientId,
        action: 'delete',
        resourceType: 'PatientDiagnostic',
        resourceId: deleted[0].id,
    });
    revalidatePath('/diagnostic');
    return { success: true };
}
