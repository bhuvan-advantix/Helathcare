import 'server-only';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { doctorPatientRelations, doctors, patients } from '@/db/schema';

export async function getAssignedDoctorId(userId: string, patientId: string): Promise<string | null> {
    const [doctor] = await db.select({ id: doctors.id })
        .from(doctors)
        .where(eq(doctors.userId, userId))
        .limit(1);
    if (!doctor) return null;

    const [relation] = await db.select({ id: doctorPatientRelations.id })
        .from(doctorPatientRelations)
        .where(and(
            eq(doctorPatientRelations.doctorId, doctor.id),
            eq(doctorPatientRelations.patientId, patientId),
        ))
        .limit(1);
    return relation ? doctor.id : null;
}

export async function canAccessPatient(userId: string, role: string, patientId: string): Promise<boolean> {
    if (role === 'patient') {
        const [patient] = await db.select({ id: patients.id })
            .from(patients)
            .where(and(eq(patients.id, patientId), eq(patients.userId, userId)))
            .limit(1);
        return Boolean(patient);
    }
    if (role === 'doctor') return Boolean(await getAssignedDoctorId(userId, patientId));
    return false;
}

// Read access follows the product's doctor workflow: a verified doctor can
// search and view any patient. Clinical writes continue to use canAccessPatient
// or getAssignedDoctorId where an assignment is required.
export async function canViewPatient(userId: string, role: string, patientId: string): Promise<boolean> {
    if (role === 'doctor') {
        const [doctor] = await db.select({ id: doctors.id })
            .from(doctors)
            .where(eq(doctors.userId, userId))
            .limit(1);
        if (!doctor) return false;
        const [patient] = await db.select({ id: patients.id })
            .from(patients)
            .where(eq(patients.id, patientId))
            .limit(1);
        return Boolean(patient);
    }
    return canAccessPatient(userId, role, patientId);
}
