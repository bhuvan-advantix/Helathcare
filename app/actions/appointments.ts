"use server";

import { db } from "@/db";
import { doctors, patients, timelineEvents, users } from "@/db/schema";
import { and, eq, like } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { syncAppointmentToAbdm } from "@/lib/abdm/sync";
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';

const DAILY_CAPACITY = 10;
const DEFAULT_SLOTS = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30'];

type AppointmentActionError = { success: false; error: string };
type AppointmentFiltersResult =
    | AppointmentActionError
    | { success: true; hospitals: string[]; specialties: string[] };
type AppointmentDoctorOption = {
    id: string;
    name: string;
    image: string | null;
    specialization: string;
    clinicName: string | null;
    hospitalTiming: string | null;
    workingDays: string | null;
    bookedSlots: string[];
    bookedToday: number;
};
type AppointmentOptionsResult =
    | AppointmentActionError
    | { success: true; dailyCapacity: number; slots: string[]; doctors: AppointmentDoctorOption[] };

function workingDayMatches(date: string, workingDays: string | null) {
    if (!workingDays) return true;
    const day = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    const value = workingDays.toLowerCase();
    return value.includes('daily') || value.includes(day.slice(0, 3)) || value.includes(day);
}

export async function getPatientAppointmentFilters(): Promise<AppointmentFiltersResult> {
    const session = await getServerSession(authOptions);
    if (!session?.user) return { success: false, error: 'Unauthorized' };

    const rows = await db.select({
        clinicName: doctors.clinicName,
        specialization: doctors.specialization,
    }).from(doctors).where(eq(doctors.approvalStatus, 'approved'));

    return {
        success: true,
        hospitals: [...new Set(rows.map(doctor => doctor.clinicName).filter((name): name is string => Boolean(name)))].sort((a, b) => a.localeCompare(b)),
        specialties: [...new Set(rows.map(doctor => doctor.specialization))].sort((a, b) => a.localeCompare(b)),
    };
}

export async function getPatientAppointmentOptions(
    date: string,
    filters: { search: string; hospital: string; specialty: string },
): Promise<AppointmentOptionsResult> {
    const session = await getServerSession(authOptions);
    if (!session?.user) return { success: false, error: 'Unauthorized' };

    const search = filters.search.trim();
    if (!search && !filters.hospital && !filters.specialty) {
        return { success: true, dailyCapacity: DAILY_CAPACITY, slots: DEFAULT_SLOTS, doctors: [] };
    }

    const doctorConditions = [eq(doctors.approvalStatus, 'approved')];
    if (filters.hospital) doctorConditions.push(eq(doctors.clinicName, filters.hospital));
    if (filters.specialty) doctorConditions.push(eq(doctors.specialization, filters.specialty));
    if (search) doctorConditions.push(like(users.name, `%${search}%`));

    const rows = await db.select({
        id: doctors.id,
        name: users.name,
        image: users.image,
        specialization: doctors.specialization,
        clinicName: doctors.clinicName,
        hospitalTiming: doctors.hospitalTiming,
        workingDays: doctors.workingDays,
    }).from(doctors)
        .innerJoin(users, eq(users.id, doctors.userId))
        .where(and(...doctorConditions));

    const booked = await db.select({ doctorId: timelineEvents.doctorId, eventDate: timelineEvents.eventDate, status: timelineEvents.status, description: timelineEvents.description })
        .from(timelineEvents)
        .where(and(eq(timelineEvents.eventType, 'appointment'), like(timelineEvents.eventDate, `${date}%`)));

    const activeBooked = booked.filter(event => event.doctorId && event.status !== 'cancelled');
    const today = new Date().toISOString().split('T')[0];
    const currentMinutes = new Date().getHours() * 60 + new Date().getMinutes();
    const pastSlots = date === today ? DEFAULT_SLOTS.filter(slot => Number(slot.slice(0, 2)) * 60 + Number(slot.slice(3)) <= currentMinutes) : [];
    return {
        success: true,
        dailyCapacity: DAILY_CAPACITY,
        slots: DEFAULT_SLOTS,
        doctors: rows.filter(doctor => workingDayMatches(date, doctor.workingDays)).map(doctor => ({
            ...doctor,
            name: doctor.name || 'Doctor',
            image: doctor.image,
            bookedSlots: [...new Set([...pastSlots, ...activeBooked.filter(event => event.doctorId === doctor.id || (!event.doctorId && event.description?.includes(`Doctor: ${doctor.name || ''}`))).map(event => event.eventDate.slice(11, 16))])],
            bookedToday: activeBooked.filter(event => event.doctorId === doctor.id || (!event.doctorId && event.description?.includes(`Doctor: ${doctor.name || ''}`))).length,
        })),
    };
}

export async function bookPatientAppointment(data: {
    doctorId: string;
    date: string;
    time: string;
    issue: string;
    issueDetails?: string;
}) {
    const session = await getServerSession(authOptions);
    if (!session?.user) return { success: false, error: 'Unauthorized' };

    const [patient] = await db.select().from(patients).where(eq(patients.userId, session.user.id)).limit(1);
    const [doctor] = await db.select({ id: doctors.id, name: users.name, specialization: doctors.specialization, clinicName: doctors.clinicName })
        .from(doctors).innerJoin(users, eq(users.id, doctors.userId))
        .where(and(eq(doctors.id, data.doctorId), eq(doctors.approvalStatus, 'approved'))).limit(1);
    if (!patient || !doctor) return { success: false, error: 'Doctor or patient profile not found' };

    const dateTime = `${data.date}T${data.time}`;
    const existing = await db.select({ id: timelineEvents.id, userId: timelineEvents.userId, eventDate: timelineEvents.eventDate, status: timelineEvents.status, doctorId: timelineEvents.doctorId, description: timelineEvents.description })
        .from(timelineEvents)
        .where(and(eq(timelineEvents.doctorId, doctor.id), like(timelineEvents.eventDate, `${data.date}%`)));
    const active = existing.filter(event => event.userId && event.status !== 'cancelled');
    if (active.length >= DAILY_CAPACITY) return { success: false, error: 'This doctor has reached the daily patient limit.' };
    if (active.some(event => event.eventDate === dateTime && (event.doctorId === doctor.id || (!event.doctorId && event.description?.includes(`Doctor: ${doctor.name || ''}`))))) return { success: false, error: 'That slot is already booked. Please choose another slot.' };

    const issueText = data.issue === 'Other' ? data.issueDetails?.trim() : data.issue;
    if (!issueText) return { success: false, error: 'Please select or enter the reason for the appointment.' };

    const [insertedAppt] = await db.insert(timelineEvents).values({
        userId: session.user.id,
        doctorId: doctor.id,
        title: `Appointment with Dr. ${doctor.name || 'Doctor'}`,
        description: [
            `Hospital: ${doctor.clinicName || 'Clinic'}`,
            `Doctor: ${doctor.name || 'Doctor'}`,
            `Specialty: ${doctor.specialization}`,
            `Time: ${data.time}`,
            `Patient age: ${patient.age ?? 'Not provided'}`,
            `Patient gender: ${patient.gender ?? 'Not provided'}`,
            `Issue: ${issueText}`,
        ].join('\n'),
        eventDate: dateTime,
        eventType: 'appointment',
        status: 'pending',
        createdBy: 'patient',
    }).returning({ id: timelineEvents.id });

    if (insertedAppt) {
        await recordClinicalAuditEvent({
            actorUserId: session.user.id,
            actorType: session.user.role,
            patientId: patient.id,
            action: 'create',
            resourceType: 'Appointment',
            resourceId: insertedAppt.id,
        });
        await syncAppointmentToAbdm({
            appointmentId: insertedAppt.id,
            patientId: patient.id,
            doctorId: doctor.id,
            userId: session.user.id,
            eventDate: dateTime,
            status: 'pending',
            title: `Appointment with Dr. ${doctor.name || 'Doctor'}`,
        });
    }

    revalidatePath('/timeline');
    revalidatePath('/doctor/dashboard');
    return { success: true };
}
