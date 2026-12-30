"use server";

import { db } from "@/db";
import { medications, patientAllergies, patientConditions, doctorPrivateNotes, timelineEvents, doctors, doctorPatientRelations } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { syncMedicationToAbdm, syncAllergyToAbdm } from "@/lib/abdm/sync";
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';

async function doctorCanAccessPatient(userId: string, patientId: string) {
    const [doctor] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, userId)).limit(1);
    if (!doctor) return false;
    const [relation] = await db.select({ id: doctorPatientRelations.id })
        .from(doctorPatientRelations)
        .where(and(eq(doctorPatientRelations.doctorId, doctor.id), eq(doctorPatientRelations.patientId, patientId)))
        .limit(1);
    return Boolean(relation);
}

// --- Generic Status Update ---
export async function updateItemStatus(
    type: 'medication' | 'allergy' | 'condition',
    itemId: string,
    status: 'active' | 'stopped' | 'hidden'
) {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'doctor') return { success: false, error: "Unauthorized" };

    try {
        let patientId: string | null = null;
        if (type === 'medication') {
            patientId = (await db.select({ patientId: medications.patientId }).from(medications).where(eq(medications.id, itemId)).limit(1))[0]?.patientId ?? null;
        } else if (type === 'allergy') {
            patientId = (await db.select({ patientId: patientAllergies.patientId }).from(patientAllergies).where(eq(patientAllergies.id, itemId)).limit(1))[0]?.patientId ?? null;
        } else if (type === 'condition') {
            patientId = (await db.select({ patientId: patientConditions.patientId }).from(patientConditions).where(eq(patientConditions.id, itemId)).limit(1))[0]?.patientId ?? null;
        }
        if (!patientId || !await doctorCanAccessPatient(session.user.id, patientId)) {
            return { success: false, error: "Unauthorized" };
        }

        if (type === 'medication') {
            const medicationStatus = status === 'active' ? 'Active' : status === 'stopped' ? 'Stopped' : 'Hidden';
            await db.update(medications).set({ status: medicationStatus }).where(eq(medications.id, itemId));
        } else if (type === 'allergy') {
            await db.update(patientAllergies).set({ status }).where(eq(patientAllergies.id, itemId));
        } else if (type === 'condition') {
            await db.update(patientConditions).set({ status }).where(eq(patientConditions.id, itemId));
        }

        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: 'doctor',
            patientId,
            action: 'update',
            resourceType: type === 'medication' ? 'Medication' : type === 'allergy' ? 'Allergy' : 'Condition',
            resourceId: itemId,
        });

        revalidatePath('/doctor/patient/[id]');
        return { success: true };
    } catch (error) {
        console.error("Error updating status:", error);
        return { success: false, error: "Failed to update status" };
    }
}

// --- Add Medication ---
export async function addMedication(data: any) {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'doctor') return { success: false, error: "Unauthorized" };

    try {
        if (!data.patientId || !await doctorCanAccessPatient(session.user.id, data.patientId)) {
            return { success: false, error: "Unauthorized" };
        }
        const [insertedMedication] = await db.insert(medications).values({
            patientId: data.patientId,
            name: data.name,
            dosage: data.dosage,
            frequency: data.frequency,
            purpose: data.purpose,
            startDate: data.startDate,
            status: 'Active',
            addedBy: `Dr. ${session.user.name}`,
            // In schema we didn't add doctorId column to medications table properly in previous steps 
            // (Wait, I checked schema.ts, I didn't add doctorId to medications, only addedBy text).
            // But I added doctorId to allergies/conditions.
            // Requirement said "append like that".
            // Implementation: addedBy text is used for display.
        }).returning({ id: medications.id });
        if (insertedMedication) {
            await recordClinicalAuditEvent({
                actorUserId: session.user.id,
                actorType: 'doctor',
                patientId: data.patientId,
                action: 'create',
                resourceType: 'Medication',
                resourceId: insertedMedication.id,
            });
            await syncMedicationToAbdm({
                medicationId: insertedMedication.id,
                patientId: data.patientId,
                userId: session.user.id,
                name: data.name,
                dosage: data.dosage,
                frequency: data.frequency,
                status: 'Active',
            });
        }
        revalidatePath('/doctor/patient/[id]');
        return { success: true };
    } catch (error) {
        return { success: false, error: "Failed to add medication" };
    }
}

// --- Add Allergy ---
export async function addAllergy(data: any) {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'doctor') return { success: false, error: "Unauthorized" };

    try {
        if (!data.patientId || !await doctorCanAccessPatient(session.user.id, data.patientId)) {
            return { success: false, error: "Unauthorized" };
        }
        const [doctor] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, session.user.id)).limit(1);
        const [insertedAllergy] = await db.insert(patientAllergies).values({
            patientId: data.patientId,
            allergen: data.allergen,
            severity: data.severity,
            reaction: data.reaction,
            status: 'active',
            addedBy: `Dr. ${session.user.name}`,
            doctorId: doctor?.id
        }).returning({ id: patientAllergies.id });
        if (insertedAllergy) {
            await recordClinicalAuditEvent({
                actorUserId: session.user.id,
                actorType: 'doctor',
                patientId: data.patientId,
                action: 'create',
                resourceType: 'Allergy',
                resourceId: insertedAllergy.id,
            });
            await syncAllergyToAbdm({
                allergyId: insertedAllergy.id,
                patientId: data.patientId,
                userId: session.user.id,
                allergen: data.allergen,
                reaction: data.reaction,
                severity: data.severity,
                status: 'active',
            });
        }
        revalidatePath('/doctor/patient/[id]');
        return { success: true };
    } catch (error) {
        return { success: false, error: "Failed to add allergy" };
    }
}

// --- Add Private Note ---
export async function addPrivateNote(data: any) {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'doctor') return { success: false, error: "Unauthorized" };

    try {
        if (!data.patientId || !await doctorCanAccessPatient(session.user.id, data.patientId)) {
            return { success: false, error: "Unauthorized" };
        }
        const [doctor] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, session.user.id)).limit(1);
        const [insertedNote] = await db.insert(doctorPrivateNotes).values({
            patientId: data.patientId,
            doctorId: doctor!.id,
            noteContent: data.noteContent
        }).returning({ id: doctorPrivateNotes.id });
        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: 'doctor',
            patientId: data.patientId,
            action: 'create',
            resourceType: 'DoctorPrivateNote',
            resourceId: insertedNote.id,
        });
        revalidatePath('/doctor/patient/[id]');
        return { success: true };
    } catch (error) {
        return { success: false, error: "Failed to save note" };
    }
}
