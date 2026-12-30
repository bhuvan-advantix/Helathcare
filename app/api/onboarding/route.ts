import { NextRequest, NextResponse } from "next/server";
import { hashLookupValue } from '@/lib/security/encrypted-fields';
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/db";
import { users, patients, doctors } from "@/db/schema";
import { eq } from "drizzle-orm";
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';
import { addStructuredPatientProfile } from '@/lib/patient/structured-profile';

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);

        if (!session?.user?.email) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        if (session.user.isOnboarded) {
            return NextResponse.json({ error: "Account is already onboarded" }, { status: 409 });
        }

        const body = await req.json();
        const { role, formData, selectedAvatar } = body || {};

        if (role !== "patient" && role !== "doctor") {
            return NextResponse.json({ error: "Invalid role. Must be 'patient' or 'doctor'." }, { status: 400 });
        }

        if (!formData || typeof formData !== "object" || typeof formData.name !== "string" || !formData.name.trim()) {
            return NextResponse.json({ error: "Valid formData with name is required." }, { status: 400 });
        }

        // Update user with role and onboarding status
        await db.update(users)
            .set({
                role: role,
                isOnboarded: true,
                image: selectedAvatar || session.user.image,
                name: formData.name,
            })
            .where(eq(users.email, session.user.email));

        // Get the updated user to get the ID
        const [user] = await db.select()
            .from(users)
            .where(eq(users.email, session.user.email))
            .limit(1);

        if (!user) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        // Create role-specific record
        if (role === "patient") {
            const [patient] = await db.insert(patients).values({
                userId: user.id,
                dateOfBirth: formData.dob,
                gender: formData.gender,
                bloodGroup: formData.bloodGroup,
                phoneNumber: formData.phone,
                phoneNumberHash: hashLookupValue(formData.phone),
                address: formData.address,
                medicalHistory: formData.medicalHistory,
            }).returning({ id: patients.id });
            await addStructuredPatientProfile(patient.id, {
                allergies: formData.allergies,
                medications: formData.currentMedications,
                conditions: formData.chronicConditions,
            });
            await recordClinicalAuditEvent({
                actorUserId: user.id,
                actorType: 'patient',
                patientId: patient.id,
                action: 'create',
                resourceType: 'PatientProfile',
                resourceId: patient.id,
            });
        } else if (role === "doctor") {
            const [doctor] = await db.insert(doctors).values({
                userId: user.id,
                specialization: formData.specialization,
                licenseNumber: formData.licenseNumber || "PENDING",
                experienceYears: parseInt(formData.experience) || 0,
                phoneNumber: formData.phone,
                bio: formData.bio || formData.address,
            }).returning({ id: doctors.id });
            await recordClinicalAuditEvent({
                actorUserId: user.id,
                actorType: 'doctor',
                action: 'create',
                resourceType: 'PractitionerProfile',
                resourceId: doctor.id,
            });
        }

        return NextResponse.json({ success: true, role });
    } catch (error) {
        console.error("Onboarding error:", error);
        return NextResponse.json({ error: "Failed to complete onboarding" }, { status: 500 });
    }
}
