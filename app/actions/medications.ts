
"use server";

import { db, ensureMedicationsSchema } from "@/db";
import { medications, doctorPatientRelations, doctors } from "@/db/schema";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { eq, and, or } from "drizzle-orm";
import { patients } from "@/db/schema";
import { syncMedicationToAbdm } from "@/lib/abdm/sync";
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';
import { canAccessPatient } from '@/lib/security/patient-access';

interface AddMedicationData {
    name: string;
    dosage?: string;
    purpose?: string;
    startDate: string;
    frequency?: string;
    durationDays?: number | null; // How many days to take (null = indefinite)
}

async function doctorCanAccessPatient(userId: string, patientId: string) {
    const [doctor] = await db.select({ id: doctors.id })
        .from(doctors)
        .where(eq(doctors.userId, userId))
        .limit(1);
    if (!doctor) return false;
    const [relation] = await db.select({ id: doctorPatientRelations.id })
        .from(doctorPatientRelations)
        .where(and(
            eq(doctorPatientRelations.doctorId, doctor.id),
            eq(doctorPatientRelations.patientId, patientId),
        ))
        .limit(1);
    return Boolean(relation);
}

export async function addMedication(patientId: string, data: AddMedicationData): Promise<{ success: boolean; error?: string }> {
    try {
        await ensureMedicationsSchema();
        const session = await getServerSession(authOptions);

        if (!session || !session.user) {
            return { success: false, error: "Unauthorized" };
        }

        if (session.user.role === 'patient') {
            const [patient] = await db.select({ id: patients.id })
                .from(patients)
                .where(and(eq(patients.id, patientId), eq(patients.userId, session.user.id)))
                .limit(1);

            if (!patient) {
                return { success: false, error: "Unauthorized" };
            }
        } else if (session.user.role === 'doctor') {
            if (!await doctorCanAccessPatient(session.user.id, patientId)) {
                return { success: false, error: "Unauthorized" };
            }
        } else {
            return { success: false, error: "Unauthorized" };
        }

        const addedBy = session.user.role === 'doctor' ? `Dr. ${session.user.name}` : 'Self';

        const [insertedMed] = await db.insert(medications).values({
            patientId: patientId,
            name: data.name,
            dosage: data.dosage,
            purpose: data.purpose,
            startDate: data.startDate,
            frequency: data.frequency,
            durationDays: data.durationDays ?? null,
            status: "Active",
            addedBy: addedBy
        }).returning({ id: medications.id });

        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: session.user.role,
            patientId,
            action: 'create',
            resourceType: 'Medication',
            resourceId: insertedMed.id,
        });

        if (insertedMed?.id) {
            await syncMedicationToAbdm({
                medicationId: insertedMed.id,
                patientId,
                userId: session.user.id,
                name: data.name,
                dosage: data.dosage,
                frequency: data.frequency,
                status: "Active",
            });
        }

        revalidatePath("/dashboard");
        revalidatePath(`/doctor/patient/${patientId}`);
        revalidatePath("/profile");
        return { success: true };
    } catch (error) {
        console.error("Failed to add medication:", error);
        return { success: false, error: "Failed to add medication" };
    }
}

export async function stopMedication(medicationId: string): Promise<{ success: boolean; error?: string }> {
    try {
        const session = await getServerSession(authOptions);

        if (!session || !session.user) {
            return { success: false, error: "Unauthorized" };
        }

        let whereClause;
        if (session.user.role === 'doctor') {
            const [medication] = await db.select({ patientId: medications.patientId })
                .from(medications).where(eq(medications.id, medicationId)).limit(1);
            if (!medication || !await doctorCanAccessPatient(session.user.id, medication.patientId)) {
                return { success: false, error: "Unauthorized" };
            }
            whereClause = eq(medications.id, medicationId);
        } else if (session.user.role === 'patient') {
            const [medication] = await db.select({ patientId: medications.patientId, addedBy: medications.addedBy })
                .from(medications).where(eq(medications.id, medicationId)).limit(1);
            if (!medication || medication.addedBy !== 'Self' ||
                !await canAccessPatient(session.user.id, 'patient', medication.patientId)) {
                return { success: false, error: "Unauthorized" };
            }
            whereClause = and(
                eq(medications.id, medicationId),
                eq(medications.patientId, medication.patientId),
                eq(medications.addedBy, 'Self'),
            );
        } else {
            return { success: false, error: "Unauthorized" };
        }

        const result = await db.update(medications)
            .set({ status: "Stopped" })
            .where(whereClause)
            .returning({ updatedId: medications.id, patientId: medications.patientId });

        if (result.length === 0) {
            return { success: false, error: "Medication not found or permission denied" };
        }

        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: session.user.role,
            patientId: result[0].patientId,
            action: 'update',
            resourceType: 'Medication',
            resourceId: result[0].updatedId,
        });

        revalidatePath("/dashboard");
        revalidatePath(`/doctor/patient/${result[0].patientId}`);
        revalidatePath("/profile");
        return { success: true };
    } catch (error) {
        console.error("Failed to stop medication:", error);
        return { success: false, error: "Failed to stop medication" };
    }
}

export async function restartMedication(medicationId: string): Promise<{ success: boolean; error?: string }> {
    try {
        const session = await getServerSession(authOptions);

        if (!session || !session.user) {
            return { success: false, error: "Unauthorized" };
        }

        let whereClause;
        if (session.user.role === 'doctor') {
            const [medication] = await db.select({ patientId: medications.patientId })
                .from(medications).where(eq(medications.id, medicationId)).limit(1);
            if (!medication || !await doctorCanAccessPatient(session.user.id, medication.patientId)) {
                return { success: false, error: "Unauthorized" };
            }
            whereClause = eq(medications.id, medicationId);
        } else if (session.user.role === 'patient') {
            const [medication] = await db.select({ patientId: medications.patientId, addedBy: medications.addedBy })
                .from(medications).where(eq(medications.id, medicationId)).limit(1);
            if (!medication || medication.addedBy !== 'Self' ||
                !await canAccessPatient(session.user.id, 'patient', medication.patientId)) {
                return { success: false, error: "Unauthorized" };
            }
            whereClause = and(
                eq(medications.id, medicationId),
                eq(medications.patientId, medication.patientId),
                eq(medications.addedBy, 'Self'),
            );
        } else {
            return { success: false, error: "Unauthorized" };
        }

        const result = await db.update(medications)
            .set({ status: "Active" })
            .where(whereClause)
            .returning({ updatedId: medications.id, patientId: medications.patientId });

        if (result.length === 0) {
            return { success: false, error: "Medication not found or permission denied" };
        }

        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: session.user.role,
            patientId: result[0].patientId,
            action: 'update',
            resourceType: 'Medication',
            resourceId: result[0].updatedId,
        });

        revalidatePath("/dashboard");
        revalidatePath(`/doctor/patient/${result[0].patientId}`);
        revalidatePath("/profile");
        return { success: true };
    } catch (error) {
        console.error("Failed to restart medication:", error);
        return { success: false, error: "Failed to restart medication" };
    }
}

export async function hideMedication(medicationId: string): Promise<{ success: boolean; error?: string }> {
    try {
        const session = await getServerSession(authOptions);

        if (!session || !session.user || session.user.role !== 'doctor') {
            return { success: false, error: "Unauthorized" };
        }

        const [medication] = await db.select({ patientId: medications.patientId })
            .from(medications).where(eq(medications.id, medicationId)).limit(1);
        if (!medication || !await doctorCanAccessPatient(session.user.id, medication.patientId)) {
            return { success: false, error: "Unauthorized" };
        }

        const result = await db.update(medications)
            .set({ status: "Hidden" })
            .where(eq(medications.id, medicationId))
            .returning({ updatedId: medications.id, patientId: medications.patientId });

        if (result.length === 0) {
            return { success: false, error: "Medication not found" };
        }

        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: session.user.role,
            patientId: result[0].patientId,
            action: 'update',
            resourceType: 'Medication',
            resourceId: result[0].updatedId,
        });

        revalidatePath(`/doctor/patient/${result[0].patientId}`);
        revalidatePath("/profile");
        return { success: true };

    } catch (error) {
        console.error("Failed to hide medication:", error);
        return { success: false, error: "Failed to hide medication" };
    }
}

export async function updateMedication(
    patientId: string,
    medicationId: string,
    data: { name: string; dosage?: string; purpose?: string; frequency?: string; startDate?: string; status?: string; durationDays?: number | null },
): Promise<{ success: boolean; error?: string }> {
    try {
        await ensureMedicationsSchema();
        const session = await getServerSession(authOptions);

        if (!session || !session.user) {
            return { success: false, error: "Unauthorized" };
        }

        let whereClause;
        if (session.user.role === 'doctor') {
            const [medication] = await db.select({ patientId: medications.patientId })
                .from(medications).where(eq(medications.id, medicationId)).limit(1);
            if (!medication || !await doctorCanAccessPatient(session.user.id, medication.patientId)) {
                return { success: false, error: "Unauthorized" };
            }
            whereClause = eq(medications.id, medicationId);
        } else if (session.user.role === 'patient') {
            const [patient] = await db.select({ id: patients.id })
                .from(patients)
                .where(and(eq(patients.id, patientId), eq(patients.userId, session.user.id)))
                .limit(1);

            if (!patient) {
                return { success: false, error: "Unauthorized" };
            }

            whereClause = and(
                eq(medications.id, medicationId),
                eq(medications.patientId, patientId),
                eq(medications.addedBy, 'Self')
            );
        } else {
            return { success: false, error: "Unauthorized" };
        }

        const result = await db.update(medications).set({
            name: data.name,
            dosage: data.dosage,
            purpose: data.purpose,
            frequency: data.frequency,
            ...(data.startDate !== undefined && { startDate: data.startDate }),
            ...(data.durationDays !== undefined && { durationDays: data.durationDays }),
            ...(data.status && { status: data.status })
        }).where(whereClause).returning({ updatedId: medications.id });

        if (result.length === 0) {
            return { success: false, error: "Medication not found or permission denied" };
        }

        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: session.user.role,
            patientId,
            action: 'update',
            resourceType: 'Medication',
            resourceId: medicationId,
        });

        revalidatePath("/dashboard");
        revalidatePath(`/doctor/patient/${patientId}`);
        revalidatePath("/profile");
        return { success: true };

    } catch (error) {
        console.error("Failed to update medication:", error);
        return { success: false, error: "Failed to update medication" };
    }
}

/**
 * Auto-stop medications that have exceeded their duration.
 * Called server-side on the patient profile page load.
 */
export async function autoStopExpiredMedications(patientId: string): Promise<void> {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user || !await canAccessPatient(session.user.id, session.user.role, patientId)) return;
        await ensureMedicationsSchema();
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Get all active meds with a duration for this patient
        const activeMeds = await db.select()
            .from(medications)
            .where(and(
                eq(medications.patientId, patientId),
                eq(medications.status, 'Active')
            ));

        for (const med of activeMeds) {
            if (!med.durationDays || !med.startDate) continue;

            const start = new Date(med.startDate);
            start.setHours(0, 0, 0, 0);
            const endDate = new Date(start);
            endDate.setDate(start.getDate() + med.durationDays);

            if (today >= endDate) {
                await db.update(medications)
                    .set({ status: 'Stopped' })
                    .where(eq(medications.id, med.id));
            }
        }
    } catch (error) {
        console.error("Failed to auto-stop expired medications:", error);
    }
}
