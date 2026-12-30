'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, ensureDiabetesSchema } from '@/db';
import { doctors, diabetesRecords } from '@/db/schema';
import { eq, desc } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { v4 as uuidv4 } from 'uuid';
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';
import { canAccessPatient, canViewPatient, getAssignedDoctorId } from '@/lib/security/patient-access';
import { cookies } from 'next/headers';
import { readSignedSession } from '@/lib/security/signed-session';

export interface DiabetesRecordInput {
    patientId: string;
    hba1c: string;
    fastingGlucose?: string;
    postPrandialGlucose?: string;
    insulinDosage?: string;
    glycemicVariability?: string;
    retinopathyStatus?: string;
    nephropathyStatus?: string;
    neuropathyStatus?: string;
    notes?: string;
    testDate: string;
}

export async function addDiabetesRecord(input: DiabetesRecordInput) {
    await ensureDiabetesSchema();
    const session = await getServerSession(authOptions);

    if (!session?.user || session.user.role !== 'doctor') return { success: false, error: 'Unauthorized' };

    const [doctorRecord] = await db
        .select()
        .from(doctors)
        .where(eq(doctors.userId, session.user.id))
        .limit(1);

    if (!doctorRecord || !await getAssignedDoctorId(session.user.id, input.patientId)) {
        return { success: false, error: 'Unauthorized' };
    }
    const doctorId = doctorRecord.id;

    const recordId = uuidv4();
    await db.insert(diabetesRecords).values({
        id: recordId,
        patientId: input.patientId,
        doctorId: doctorId,
        hba1c: input.hba1c.trim(),
        fastingGlucose: input.fastingGlucose?.trim() || null,
        postPrandialGlucose: input.postPrandialGlucose?.trim() || null,
        insulinDosage: input.insulinDosage?.trim() || null,
        glycemicVariability: input.glycemicVariability?.trim() || 'Moderate',
        retinopathyStatus: input.retinopathyStatus?.trim() || 'Clear',
        nephropathyStatus: input.nephropathyStatus?.trim() || 'Normal',
        neuropathyStatus: input.neuropathyStatus?.trim() || 'None',
        notes: input.notes?.trim() || null,
        testDate: input.testDate || new Date().toISOString().split('T')[0],
        recordedAt: new Date(),
    });
    await recordClinicalAuditEvent({
        actorUserId: session.user.id,
        actorType: session.user.role,
        patientId: input.patientId,
        action: 'create',
        resourceType: 'DiabetesRecord',
        resourceId: recordId,
    });

    revalidatePath('/doctor');
    revalidatePath('/diagnostic');
    revalidatePath('/dashboard');
    return { success: true };
}

export async function getDiabetesRecordsForPatient(patientId: string) {
    await ensureDiabetesSchema();
    const session = await getServerSession(authOptions);
    if (!session?.user || !await canViewPatient(session.user.id, session.user.role, patientId)) return [];
    const records = await db
        .select()
        .from(diabetesRecords)
        .where(eq(diabetesRecords.patientId, patientId))
        .orderBy(desc(diabetesRecords.testDate));

    await recordClinicalAuditEvent({
        actorUserId: session.user.id,
        actorType: session.user.role,
        patientId,
        action: 'read',
        resourceType: 'DiabetesRecord',
        resourceId: patientId,
    });

    return records.map(r => ({
        id: r.id,
        patientId: r.patientId,
        doctorId: r.doctorId,
        hba1c: r.hba1c,
        fastingGlucose: r.fastingGlucose,
        postPrandialGlucose: r.postPrandialGlucose,
        insulinDosage: r.insulinDosage,
        glycemicVariability: r.glycemicVariability,
        retinopathyStatus: r.retinopathyStatus,
        nephropathyStatus: r.nephropathyStatus,
        neuropathyStatus: r.neuropathyStatus,
        notes: r.notes,
        testDate: r.testDate,
        recordedAt: r.recordedAt ? r.recordedAt.toISOString() : null,
    }));
}

export async function getAllDiabetesRecords() {
    const cookieStore = await cookies();
    const adminId = readSignedSession(cookieStore.get('admin_session')?.value, 'admin');
    if (!adminId) return [];
    await ensureDiabetesSchema();
    const records = await db
        .select()
        .from(diabetesRecords)
        .orderBy(desc(diabetesRecords.recordedAt));


    await recordClinicalAuditEvent({
        actorUserId: adminId,
        actorType: 'admin',
        action: 'read',
        resourceType: 'DiabetesRecordList',
        resourceId: 'all',
        metadata: { resultCount: records.length },
    });

    return records.map(r => ({
        id: r.id,
        patientId: r.patientId,
        hba1c: r.hba1c,
        fastingGlucose: r.fastingGlucose,
        postPrandialGlucose: r.postPrandialGlucose,
        insulinDosage: r.insulinDosage,
        glycemicVariability: r.glycemicVariability,
        retinopathyStatus: r.retinopathyStatus,
        nephropathyStatus: r.nephropathyStatus,
        neuropathyStatus: r.neuropathyStatus,
        testDate: r.testDate,
    }));
}
