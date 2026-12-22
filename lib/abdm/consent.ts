import { and, eq, gt, isNull, lt, or } from 'drizzle-orm';
import { db } from '@/db';
import { abdmConsentRecords } from '@/db/schema';

export interface AbdmConsentCheck {
    patientId: string;
    requesterId?: string;
    purpose: string;
    at?: Date;
}

export async function requireAbdmConsent(input: AbdmConsentCheck) {
    const at = input.at ?? new Date();
    const rows = await db.select().from(abdmConsentRecords).where(and(
        eq(abdmConsentRecords.patientId, input.patientId),
        eq(abdmConsentRecords.status, 'granted'),
        eq(abdmConsentRecords.purpose, input.purpose),
        or(isNull(abdmConsentRecords.expiresAt), gt(abdmConsentRecords.expiresAt, at)),
        or(isNull(abdmConsentRecords.dateFrom), lt(abdmConsentRecords.dateFrom, at)),
        or(isNull(abdmConsentRecords.dateTo), gt(abdmConsentRecords.dateTo, at)),
    )).limit(20);
    const matching = input.requesterId
        ? rows.find(row => !row.requesterId || row.requesterId === input.requesterId)
        : rows[0];
    if (!matching) throw new Error('ABDM export denied: no active patient consent matches this purpose and requester.');
    return matching;
}
