import 'server-only';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { medications, patientAllergies, patientConditions } from '@/db/schema';

export function parseProfileItems(value: unknown): string[] {
    if (typeof value !== 'string') return [];
    const text = value.trim();
    if (!text || /^(none|n\/a|na|no known allergies|no known conditions|routine health screening|screened|undefined)$/i.test(text)) return [];
    return text.split(/[,;\n•]+/).map(item => item.trim()).filter(Boolean);
}

export async function addStructuredPatientProfile(patientId: string, input: {
    allergies?: unknown;
    medications?: unknown;
    conditions?: unknown;
}, addedBy = 'patient') {
    for (const allergen of parseProfileItems(input.allergies)) {
        const [existing] = await db.select({ id: patientAllergies.id }).from(patientAllergies)
            .where(and(eq(patientAllergies.patientId, patientId), eq(patientAllergies.allergen, allergen))).limit(1);
        if (!existing) await db.insert(patientAllergies).values({ patientId, allergen, status: 'active', addedBy });
    }
    for (const name of parseProfileItems(input.medications)) {
        const rows = await db.select({ id: medications.id, name: medications.name }).from(medications)
            .where(eq(medications.patientId, patientId));
        if (!rows.some(row => row.name.trim().toLowerCase() === name.toLowerCase())) {
            await db.insert(medications).values({ patientId, name, status: 'Active', addedBy });
        }
    }
    for (const conditionName of parseProfileItems(input.conditions)) {
        const [existing] = await db.select({ id: patientConditions.id }).from(patientConditions)
            .where(and(eq(patientConditions.patientId, patientId), eq(patientConditions.conditionName, conditionName))).limit(1);
        if (!existing) await db.insert(patientConditions).values({ patientId, conditionName, status: 'active', addedBy });
    }
}

export async function replaceStructuredPatientList(patientId: string, kind: 'allergies' | 'conditions', value: unknown) {
    const items = parseProfileItems(value);
    const wanted = new Set(items.map(item => item.toLowerCase()));
    if (kind === 'allergies') {
        const current = await db.select().from(patientAllergies).where(eq(patientAllergies.patientId, patientId));
        const known = new Set(current.map(row => row.allergen.toLowerCase()));
        for (const row of current) {
            const shouldBeActive = wanted.has(row.allergen.toLowerCase());
            if (row.status !== (shouldBeActive ? 'active' : 'stopped')) {
                await db.update(patientAllergies).set({ status: shouldBeActive ? 'active' : 'stopped' }).where(eq(patientAllergies.id, row.id));
            }
        }
        for (const item of items) if (!known.has(item.toLowerCase())) {
            await db.insert(patientAllergies).values({ patientId, allergen: item, status: 'active', addedBy: 'patient' });
        }
        return;
    }
    const current = await db.select().from(patientConditions).where(eq(patientConditions.patientId, patientId));
    const known = new Set(current.map(row => row.conditionName.toLowerCase()));
    for (const row of current) {
        const shouldBeActive = wanted.has(row.conditionName.toLowerCase());
        if (row.status !== (shouldBeActive ? 'active' : 'stopped')) {
            await db.update(patientConditions).set({ status: shouldBeActive ? 'active' : 'stopped' }).where(eq(patientConditions.id, row.id));
        }
    }
    for (const item of items) if (!known.has(item.toLowerCase())) {
        await db.insert(patientConditions).values({ patientId, conditionName: item, status: 'active', addedBy: 'patient' });
    }
}
