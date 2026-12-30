import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users, patients, doctors, patientConditions } from "@/db/schema";
import { and, eq, like, or, inArray } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== 'doctor') {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [doctor] = await db.select({ id: doctors.id })
        .from(doctors)
        .where(eq(doctors.userId, session.user.id))
        .limit(1);
    if (!doctor) return NextResponse.json({ error: "Doctor profile not found" }, { status: 403 });

    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q')?.trim() ?? '';

    if (query.length < 3) {
        return NextResponse.json({ patients: [] });
    }

    try {
        const searchPattern = `%${query}%`;

        // Search sensitive fields after Drizzle has decrypted them server-side.
        const rawPatients = await db.select({
            id: patients.id, // We want the PATIENT ID for actions/links
            userId: users.id,
            name: users.name,
            email: users.email,
            image: users.image,
            customId: users.customId,
            role: users.role,
            age: patients.age,
            gender: patients.gender,
            dateOfBirth: patients.dateOfBirth,
            phoneNumber: patients.phoneNumber,
        })
            .from(patients)
            .innerJoin(users, eq(users.id, patients.userId))
            .where(
                and(
                    eq(users.role, 'patient'),
                    or(
                        like(users.customId, searchPattern),
                        like(users.name, searchPattern),
                        like(users.email, searchPattern),
                    )
                )
            );

        const phoneOrConditionMatches = await db.select({
            id: patients.id,
            userId: users.id,
            name: users.name,
            email: users.email,
            image: users.image,
            customId: users.customId,
            role: users.role,
            age: patients.age,
            gender: patients.gender,
            dateOfBirth: patients.dateOfBirth,
            phoneNumber: patients.phoneNumber,
        }).from(patients)
            .innerJoin(users, eq(users.id, patients.userId))
            .where(eq(users.role, 'patient'));

        const patientIds = phoneOrConditionMatches.map(patient => patient.id);
        const conditionRows = patientIds.length
            ? await db.select({ patientId: patientConditions.patientId, conditionName: patientConditions.conditionName })
                .from(patientConditions)
                .where(and(inArray(patientConditions.patientId, patientIds), eq(patientConditions.status, 'active')))
            : [];
        const conditionsByPatient = new Map<string, string[]>();
        for (const row of conditionRows) conditionsByPatient.set(row.patientId, [
            ...(conditionsByPatient.get(row.patientId) ?? []), row.conditionName,
        ]);

        const matches = [...rawPatients, ...phoneOrConditionMatches.filter((p) =>
            p.phoneNumber?.includes(query) || (conditionsByPatient.get(p.id) ?? []).some(condition => condition.toLowerCase().includes(query.toLowerCase())))];
        const uniquePatients = [...new Map(matches.map((p) => [p.id, p])).values()].slice(0, 15);


        const matchingPatients = uniquePatients.map(p => {
            let age = p.age;
            if (p.dateOfBirth) {
                const birthDate = new Date(p.dateOfBirth);
                const today = new Date();
                let calculatedAge = today.getFullYear() - birthDate.getFullYear();
                const m = today.getMonth() - birthDate.getMonth();
                if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
                    calculatedAge--;
                }
                age = calculatedAge;
            }
            return { ...p, age, chronicConditions: (conditionsByPatient.get(p.id) ?? []).join(', ') };
        });

        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: 'doctor',
            action: 'read',
            resourceType: 'PatientSearch',
            resourceId: 'directory',
            metadata: { resultCount: matchingPatients.length },
        });

        return NextResponse.json({ patients: matchingPatients });
    } catch (error) {
        console.error("Error searching patients:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
