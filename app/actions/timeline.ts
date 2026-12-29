"use server";

import { db } from "@/db";
import { timelineEvents, labReports, users, doctors, patients } from "@/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { v4 as uuidv4 } from 'uuid';
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';

export type TimelineEvent = {
    id: string;
    userId: string;
    title: string;
    description: string | null;
    eventDate: string;
    eventType: string;
    status: string | null;
    reportId?: string | null;
    doctorId?: string | null;
    createdBy?: string | null;
    createdAt: Date | null;
};

export async function getTimelineEvents(userId: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.id !== userId) {
            return { success: false, error: "Unauthorized" };
        }
        // 1. Fetch Patient ID
        const [patient] = await db.select().from(patients).where(eq(patients.userId, userId)).limit(1);

        // 2. Fetch Manual Timeline Events
        const manualEvents = await db.select().from(timelineEvents)
            .where(eq(timelineEvents.userId, userId));

        // 3. Fetch Lab Reports (if patient exists)
        let reportEvents: any[] = [];
        if (patient) {
            const reports = await db.select().from(labReports)
                .where(eq(labReports.patientId, patient.id));

            reportEvents = reports.map(r => {
                const labName = r.labName || 'Lab';
                const uploadDate = (() => {
                    const d = r.reportDate || r.uploadedAt;
                    const dateToParse = d ? d : new Date();
                    const parsed = new Date(dateToParse);
                    return !isNaN(parsed.getTime())
                        ? parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                        : 'Unknown date';
                })();
                return {
                    id: r.id,
                    userId: userId,
                    title: r.fileName || 'Lab Report',
                    description: `${labName} · ${uploadDate}`,
                    eventDate: (() => {
                        const d = r.reportDate || r.uploadedAt;
                        const dateToParse = d ? d : new Date();
                        const parsed = new Date(dateToParse);
                        return !isNaN(parsed.getTime()) ? parsed.toISOString().split('T')[0] : new Date().toISOString().split('T')[0];
                    })(),
                    eventType: 'test',
                    status: 'completed',
                    reportId: r.id,
                    createdBy: 'system',
                    createdAt: r.uploadedAt,
                    isReport: true,
                };
            });
        }

        // 4. Merge and Sort
        // We need a unified type.
        const allEvents = [...manualEvents, ...reportEvents].sort((a, b) => {
            const dateA = new Date(a.eventDate).getTime();
            const dateB = new Date(b.eventDate).getTime();
            return dateB - dateA; // Descending
        });

        if (patient) await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: session.user.role,
            patientId: patient.id,
            action: 'read',
            resourceType: 'ClinicalTimeline',
            resourceId: patient.id,
        });

        return { success: true, events: allEvents };
    } catch (error) {
        console.error("Error fetching timeline events:", error);
        return { success: false, error: "Failed to fetch timeline events" };
    }
}

export async function addTimelineEvent(data: {
    userId: string;
    title: string;
    description?: string;
    eventDate: string;
    eventType: string;
    status?: string;
    reportId?: string;
}) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.id !== data.userId || session.user.role !== 'patient') {
            return { success: false, error: "Unauthorized" };
        }

        if (data.reportId) {
            const [patient] = await db.select({ id: patients.id })
                .from(patients)
                .where(eq(patients.userId, session.user.id))
                .limit(1);
            const [report] = patient
                ? await db.select({ id: labReports.id })
                    .from(labReports)
                    .where(and(eq(labReports.id, data.reportId), eq(labReports.patientId, patient.id)))
                    .limit(1)
                : [];
            if (!report) return { success: false, error: "Unauthorized" };
        }

        const [insertedEvent] = await db.insert(timelineEvents).values({
            userId: data.userId,
            title: data.title,
            description: data.description,
            eventDate: data.eventDate,
            eventType: data.eventType,
            status: data.status || 'pending',
            reportId: data.reportId,
            createdBy: 'patient', // manually added by patient
        }).returning({ id: timelineEvents.id });

        const [patientForAudit] = await db.select({ id: patients.id })
            .from(patients).where(eq(patients.userId, session.user.id)).limit(1);
        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: session.user.role,
            patientId: patientForAudit?.id,
            action: 'create',
            resourceType: 'TimelineEvent',
            resourceId: insertedEvent.id,
        });

        revalidatePath('/timeline');
        return { success: true };
    } catch (error) {
        console.error("Error adding timeline event:", error);
        return { success: false, error: "Failed to add event" };
    }
}
