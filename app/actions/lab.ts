"use server";

import { db } from "@/db";
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';
import { labAccounts, patients, users } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { createSignedSession, readSignedSession } from "@/lib/security/signed-session";
import { allowSecurityAttempt } from "@/lib/security/rate-limit";
import type { DocumentRoute } from "./documentRouter";
import { extractAndSaveLabReportByPatientId } from "./labReports";

const LAB_SESSION_COOKIE = "lab_session";

// ─── Lab Auth ────────────────────────────────────────────────────────────────

export async function labLogin(email: string, password: string): Promise<{ success: boolean; error?: string; labId?: string }> {
    if (!allowSecurityAttempt(`lab:${email.trim().toLowerCase()}`)) return { success: false, error: "Too many login attempts. Try again later." };
    const [lab] = await db.select().from(labAccounts).where(eq(labAccounts.email, email)).limit(1);
    if (!lab) return { success: false, error: "No lab account found with this email." };
    if (!lab.isActive) return { success: false, error: "This lab account has been disabled. Contact admin." };

    const valid = await bcrypt.compare(password, lab.password);
    if (!valid) return { success: false, error: "Incorrect password." };

    const cookieStore = await cookies();
    cookieStore.set(LAB_SESSION_COOKIE, createSignedSession(lab.id, "lab", 60 * 60 * 12), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 12, // 12 hours
        path: "/",
    });

    return { success: true, labId: lab.id };
}

export async function labLogout() {
    const cookieStore = await cookies();
    cookieStore.delete(LAB_SESSION_COOKIE);
}

export async function getLabSession(): Promise<{ labId: string; labName: string; email: string } | null> {
    const cookieStore = await cookies();
    const labId = readSignedSession(cookieStore.get(LAB_SESSION_COOKIE)?.value, "lab");
    if (!labId) return null;

    const [lab] = await db.select().from(labAccounts).where(eq(labAccounts.id, labId)).limit(1);
    if (!lab || !lab.isActive) return null;

    return { labId: lab.id, labName: lab.labName, email: lab.email };
}

// ─── Patient Search ───────────────────────────────────────────────────────────

export async function searchPatientForLab(query: string) {
    const session = await getLabSession();
    if (!session) return null;

    const trimmed = query.trim();
    if (!trimmed) return null;

    // Build the search value: add # prefix if missing
    const searchVal = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;

    // Case-insensitive match using SQLite LOWER()
    let user: { id: string; name: string | null; email: string; customId: string | null } | undefined;

    // First try exact case-insensitive match (e.g. "#Nrivaa007" or "#NRIVAA007")
    const exactResults = await db.select().from(users)
        .where(sql`LOWER(${users.customId}) = LOWER(${searchVal})`)
        .limit(1);

    if (exactResults.length > 0) {
        user = exactResults[0];
    } else {
        // Fallback: search by suffix digits only (e.g. user types "007" or "7")
        const digits = trimmed.replace(/\D/g, '');
        if (digits) {
            const suffixResults = await db.select().from(users)
                .where(sql`${users.customId} LIKE ${'%' + digits}`)
                .limit(1);
            if (suffixResults.length > 0) user = suffixResults[0];
        }
    }

    if (!user) return null;

    const [patient] = await db.select().from(patients).where(eq(patients.userId, user.id)).limit(1);
    if (!patient) return null;

    await recordClinicalAuditEvent({
        actorUserId: session.labId,
        actorType: 'lab',
        patientId: patient.id,
        action: 'read',
        resourceType: 'PatientLabSearch',
        resourceId: patient.id,
    });

    return {
        patientId: patient.id,
        name: user.name,
        customId: user.customId,
        gender: patient.gender,
        age: patient.age,
        bloodGroup: patient.bloodGroup,
        city: patient.city,
        phone: patient.phoneNumber,
    };
}

// ─── Lab Upload ───────────────────────────────────────────────────────────────

export async function labUploadReport(data: {
    patientId: string;
    cloudinaryUrl: string;
    fileName: string;
    fileSize: number;
    labName: string;
    documentRoute?: DocumentRoute;
    sourceMimeType?: string;
}): Promise<{ success: boolean; error?: string; reExtracted?: boolean }> {
    const session = await getLabSession();
    if (!session) return { success: false, error: "Unauthorized. Please login again." };

    // Check if this file already exists for this patient in the database
    const { labReports } = await import('@/db/schema');
    const { and } = await import('drizzle-orm');
    const [existing] = await db
        .select({ id: labReports.id, extractedData: labReports.extractedData })
        .from(labReports)
        .where(and(eq(labReports.patientId, data.patientId), eq(labReports.fileName, data.fileName)))
        .limit(1);

    if (existing) {
        const existingResults = Array.isArray(existing.extractedData)
            ? existing.extractedData
            : ((existing.extractedData as any)?.results || []);
        if (existingResults.length === 0) {
            // Re-extract features for the existing report that had 0 parameters
            const reResult = await extractAndSaveLabReportByPatientId({
                patientId: data.patientId,
                cloudinaryUrl: data.cloudinaryUrl,
                fileName: data.fileName,
                fileSize: data.fileSize,
                labNameOverride: data.labName || session.labName,
                documentRoute: data.documentRoute,
                sourceMimeType: data.sourceMimeType,
            });
            if (reResult.success) {
                await db.delete(labReports).where(eq(labReports.id, existing.id));
                await recordClinicalAuditEvent({
                    actorUserId: session.labId,
                    actorType: 'lab',
                    patientId: data.patientId,
                    action: 'update',
                    resourceType: 'LabReport',
                    resourceId: existing.id,
                });
                revalidatePath('/dashboard');
            }
            return reResult.success
                ? { success: true, reExtracted: true }
                : { success: false, error: reResult.error || "Re-extraction failed" };
        }
    }

    // Run full LlamaParse + Mistral AI extraction pipeline
    const result = await extractAndSaveLabReportByPatientId({
        patientId: data.patientId,
        cloudinaryUrl: data.cloudinaryUrl,
        fileName: data.fileName,
        fileSize: data.fileSize,
        labNameOverride: data.labName || session.labName,
        documentRoute: data.documentRoute,
        sourceMimeType: data.sourceMimeType,
    });

    if (result.success) {
        revalidatePath('/dashboard');
        const [report] = await db.select({ id: labReports.id })
            .from(labReports)
            .where(and(eq(labReports.patientId, data.patientId), eq(labReports.fileName, data.fileName)))
            .orderBy(desc(labReports.uploadedAt))
            .limit(1);
        await recordClinicalAuditEvent({
            actorUserId: session.labId,
            actorType: 'lab',
            patientId: data.patientId,
            action: 'create',
            resourceType: 'LabReport',
            resourceId: report?.id,
        });
    }

    return result.success
        ? { success: true }
        : { success: false, error: result.error || "Upload failed" };
}

