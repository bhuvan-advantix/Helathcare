"use server";

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { and, asc, eq, gte, isNull, sql } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { db, ensurePharmacySchema } from '@/db';
import { pharmacyAccounts, pharmacyStock, pharmacyStockAudit } from '@/db/schema';
import { checkAdminSession } from '@/app/actions/admin';
import { allowSecurityAttempt } from '@/lib/security/rate-limit';
import { createSignedSession, readSignedSession } from '@/lib/security/signed-session';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { hashEmail, hashMedicineName } from '@/lib/security/encrypted-fields';

const PHARMACY_COOKIE = 'pharmacy_session';

export async function applyForPharmacy(data: {
    pharmacyName: string; contactName: string; email: string; password: string;
    phone: string; address: string; city: string; licenseNumber: string;
}) {
    await ensurePharmacySchema();
    const pharmacyName = data.pharmacyName.trim();
    const contactName = data.contactName.trim();
    const email = data.email.trim().toLowerCase();
    const phone = data.phone.trim();
    const address = data.address.trim();
    const city = data.city.trim();
    const licenseNumber = data.licenseNumber.trim();
    if (!pharmacyName || !contactName || !email || !phone || !address || !city || !licenseNumber) {
        return { success: false as const, error: 'Complete all pharmacy and contact fields.' };
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) return { success: false as const, error: 'Enter a valid email address.' };
    if (data.password.length < 10) return { success: false as const, error: 'Password must be at least 10 characters.' };
    if (!allowSecurityAttempt(`pharmacy-apply:${email}`)) return { success: false as const, error: 'Too many attempts. Try again later.' };

    const emailHash = hashEmail(email);
    const [existingByHash] = await db.select({ id: pharmacyAccounts.id }).from(pharmacyAccounts).where(eq(pharmacyAccounts.emailHash, emailHash)).limit(1);
    const legacyRows = existingByHash ? [] : await db.select({ id: pharmacyAccounts.id, email: pharmacyAccounts.email }).from(pharmacyAccounts).where(isNull(pharmacyAccounts.emailHash));
    const existing = existingByHash || legacyRows.find(row => row.email.trim().toLowerCase() === email);
    if (existing) return { success: false as const, error: 'An application already exists for this email.' };
    const password = await bcrypt.hash(data.password, 12);
    await db.insert(pharmacyAccounts).values({ pharmacyName, contactName, email, emailHash, password, phone, address, city, licenseNumber, status: 'pending' });
    revalidatePath('/admin/dashboard');
    return { success: true as const };
}

export async function pharmacyLogin(emailInput: string, passwordInput: string) {
    await ensurePharmacySchema();
    const email = emailInput.trim().toLowerCase();
    if (!allowSecurityAttempt(`pharmacy-login:${email}`)) return { success: false as const, error: 'Too many login attempts. Try again later.' };
    const emailHash = hashEmail(email);
    const [matchedAccount] = await db.select().from(pharmacyAccounts).where(eq(pharmacyAccounts.emailHash, emailHash)).limit(1);
    const legacyRows = matchedAccount ? [] : await db.select().from(pharmacyAccounts).where(isNull(pharmacyAccounts.emailHash));
    const account = matchedAccount || legacyRows.find(row => row.email.trim().toLowerCase() === email);
    if (!account || !(await bcrypt.compare(passwordInput, account.password))) {
        return { success: false as const, error: 'Invalid email or password.' };
    }
    if (account.status !== 'approved') {
        return { success: false as const, error: account.status === 'pending' ? 'Your application is waiting for admin approval.' : 'This pharmacy account is not active. Contact support.' };
    }
    const cookieStore = await cookies();
    cookieStore.set(PHARMACY_COOKIE, createSignedSession(account.id, 'pharmacy', 60 * 60 * 12), {
        httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 60 * 60 * 12, path: '/',
    });
    return { success: true as const };
}

export async function pharmacyLogout() {
    const cookieStore = await cookies();
    cookieStore.delete(PHARMACY_COOKIE);
}

export async function getPharmacySession() {
    await ensurePharmacySchema();
    const cookieStore = await cookies();
    const pharmacyId = readSignedSession(cookieStore.get(PHARMACY_COOKIE)?.value, 'pharmacy');
    if (!pharmacyId) return null;
    const [account] = await db.select({ id: pharmacyAccounts.id, pharmacyName: pharmacyAccounts.pharmacyName })
        .from(pharmacyAccounts).where(and(eq(pharmacyAccounts.id, pharmacyId), eq(pharmacyAccounts.status, 'approved'))).limit(1);
    return account ?? null;
}

export async function getMyPharmacyStock() {
    const session = await getPharmacySession();
    if (!session) return [];
    const rows = await db.select().from(pharmacyStock).where(eq(pharmacyStock.pharmacyId, session.id)).orderBy(asc(pharmacyStock.id));
    return rows.sort((a, b) => a.medicineName.localeCompare(b.medicineName));
}

export async function savePharmacyStock(data: { medicineName: string; strength: string; form: string; batchNumber: string; expiryDate: string; quantity: number }) {
    const session = await getPharmacySession();
    if (!session) return { success: false as const, error: 'Sign in to an approved pharmacy account.' };
    const medicineName = data.medicineName.trim().slice(0, 120);
    const medicineNameHash = hashMedicineName(medicineName);
    const strength = data.strength.trim().slice(0, 60);
    const form = data.form.trim().slice(0, 60);
    const batchNumber = data.batchNumber.trim().slice(0, 80);
    const expiryDate = data.expiryDate.trim();
    const quantity = Number(data.quantity);
    if (!medicineName) return { success: false as const, error: 'Medicine name is required.' };
    if (!batchNumber) return { success: false as const, error: 'Batch or lot number is required.' };
    const parsedExpiry = new Date(`${expiryDate}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) || Number.isNaN(parsedExpiry.getTime()) || parsedExpiry.toISOString().slice(0, 10) !== expiryDate) {
        return { success: false as const, error: 'Enter a valid expiry date.' };
    }
    if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 1000000) return { success: false as const, error: 'Enter a whole stock quantity from 0 to 1,000,000.' };

    const now = new Date();
    try {
        await db.transaction(async tx => {
            const [existing] = await tx.select().from(pharmacyStock).where(and(
                eq(pharmacyStock.pharmacyId, session.id), eq(pharmacyStock.medicineNameHash, medicineNameHash),
                eq(pharmacyStock.strength, strength), eq(pharmacyStock.form, form),
                eq(pharmacyStock.batchNumber, batchNumber), eq(pharmacyStock.expiryDate, expiryDate),
            )).limit(1);
            let stockLotId: string;
            const before = existing?.quantity ?? 0;
            if (existing) {
                const [updated] = await tx.update(pharmacyStock).set({ medicineName, medicineNameHash, quantity, updatedAt: now })
                    .where(and(eq(pharmacyStock.id, existing.id), eq(pharmacyStock.quantity, existing.quantity))).returning({ id: pharmacyStock.id });
                if (!updated) throw new Error('Stock changed while saving. Refresh the stock list and try again.');
                stockLotId = updated.id;
            } else {
                const [created] = await tx.insert(pharmacyStock).values({ pharmacyId: session.id, medicineName, medicineNameHash, strength, form, batchNumber, expiryDate, quantity, updatedAt: now }).returning({ id: pharmacyStock.id });
                stockLotId = created.id;
            }
            await tx.insert(pharmacyStockAudit).values({
                pharmacyId: session.id, actorPharmacyId: session.id, stockLotId, action: 'stock_saved',
                medicineName,
                strength, form, batchNumber, expiryDate, quantityBefore: before, quantityAfter: quantity, quantityDelta: quantity - before, eventAt: now,
            });
        });
    } catch (error) {
        return { success: false as const, error: error instanceof Error ? error.message : 'Unable to save stock.' };
    }
    revalidatePath('/pharmacy/dashboard');
    revalidatePath('/pharmacies');
    return { success: true as const };
}

export async function deletePharmacyStock(stockId: string) {
    const session = await getPharmacySession();
    if (!session) return { success: false as const, error: 'Sign in to an approved pharmacy account.' };
    await db.transaction(async tx => {
        const [row] = await tx.select().from(pharmacyStock).where(and(eq(pharmacyStock.id, stockId), eq(pharmacyStock.pharmacyId, session.id))).limit(1);
        if (!row) return;
        await tx.insert(pharmacyStockAudit).values({
            pharmacyId: session.id, actorPharmacyId: session.id, stockLotId: row.id, action: 'listing_removed',
            medicineName: row.medicineName,
            strength: row.strength, form: row.form, batchNumber: row.batchNumber, expiryDate: row.expiryDate,
            quantityBefore: row.quantity, quantityAfter: 0, quantityDelta: -row.quantity, eventAt: new Date(),
        });
        await tx.delete(pharmacyStock).where(and(eq(pharmacyStock.id, stockId), eq(pharmacyStock.pharmacyId, session.id)));
    });
    revalidatePath('/pharmacy/dashboard');
    revalidatePath('/pharmacies');
    return { success: true as const };
}

export async function markPharmacyStockOut(stockId: string) {
    const session = await getPharmacySession();
    if (!session) return { success: false as const, error: 'Sign in to an approved pharmacy account.' };
    const now = new Date();
    const [row] = await db.select().from(pharmacyStock).where(and(eq(pharmacyStock.id, stockId), eq(pharmacyStock.pharmacyId, session.id))).limit(1);
    if (!row) return { success: false as const, error: 'Stock listing was not found.' };
    if (row.quantity === 0) return { success: false as const, error: 'This batch is already out of stock.' };
    await db.transaction(async tx => {
        const [updated] = await tx.update(pharmacyStock).set({ quantity: 0, updatedAt: now })
            .where(and(eq(pharmacyStock.id, stockId), eq(pharmacyStock.pharmacyId, session.id), eq(pharmacyStock.quantity, row.quantity)))
            .returning({ id: pharmacyStock.id });
        if (!updated) throw new Error('Stock changed while updating. Refresh the stock list and try again.');
        await tx.insert(pharmacyStockAudit).values({
            pharmacyId: session.id, actorPharmacyId: session.id, stockLotId: row.id, action: 'marked_out_of_stock',
            medicineName: row.medicineName,
            strength: row.strength, form: row.form, batchNumber: row.batchNumber, expiryDate: row.expiryDate,
            quantityBefore: row.quantity, quantityAfter: 0, quantityDelta: -row.quantity, eventAt: now,
        });
    });
    revalidatePath('/pharmacy/dashboard');
    revalidatePath('/pharmacies');
    return { success: true as const };
}

export async function recordPharmacySale(data: {
    medicineName: string; strength: string; form: string; quantity: number;
}) {
    const session = await getPharmacySession();
    if (!session) return { success: false as const, error: 'Sign in to an approved pharmacy account.' };
    const medicineName = data.medicineName.trim();
    const medicineNameHash = hashMedicineName(medicineName);
    const strength = data.strength.trim();
    const form = data.form.trim();
    const quantity = Number(data.quantity);
    if (!medicineName || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000) {
        return { success: false as const, error: 'Enter a whole number of units sold greater than zero.' };
    }

    const today = new Date().toISOString().slice(0, 10);
    let result: { success: true } | { success: false; error: string };
    try {
        result = await db.transaction(async (tx) => {
        const lots = await tx.select({
            id: pharmacyStock.id, quantity: pharmacyStock.quantity, medicineName: pharmacyStock.medicineName,
            strength: pharmacyStock.strength, form: pharmacyStock.form, batchNumber: pharmacyStock.batchNumber,
            expiryDate: pharmacyStock.expiryDate,
        })
            .from(pharmacyStock)
            .where(and(
                eq(pharmacyStock.pharmacyId, session.id),
                eq(pharmacyStock.medicineNameHash, medicineNameHash),
                eq(pharmacyStock.strength, strength),
                eq(pharmacyStock.form, form),
                gte(pharmacyStock.expiryDate, today),
                sql`${pharmacyStock.quantity} > 0`,
            ))
            .orderBy(asc(pharmacyStock.expiryDate), asc(pharmacyStock.updatedAt), asc(pharmacyStock.id));

        const available = lots.reduce((sum, lot) => sum + lot.quantity, 0);
        if (available < quantity) {
            return { success: false as const, error: `Only ${available} unexpired units are available across these batches.` };
        }

        let remainingToSell = quantity;
        const now = new Date();
        for (const lot of lots) {
            if (remainingToSell === 0) break;
            const soldFromLot = Math.min(lot.quantity, remainingToSell);
            const [updated] = await tx.update(pharmacyStock)
                .set({ quantity: lot.quantity - soldFromLot, updatedAt: now })
                .where(and(eq(pharmacyStock.id, lot.id), eq(pharmacyStock.pharmacyId, session.id), eq(pharmacyStock.quantity, lot.quantity)))
                .returning({ id: pharmacyStock.id });
            if (!updated) throw new Error('Stock changed while recording the sale. Refresh the stock list and try again.');
            await tx.insert(pharmacyStockAudit).values({
                pharmacyId: session.id, actorPharmacyId: session.id, stockLotId: lot.id, action: 'sale_recorded',
                medicineName: lot.medicineName,
                strength: lot.strength, form: lot.form, batchNumber: lot.batchNumber, expiryDate: lot.expiryDate,
                quantityBefore: lot.quantity,
                quantityAfter: lot.quantity - soldFromLot, quantityDelta: -soldFromLot, eventAt: now,
            });
            remainingToSell -= soldFromLot;
        }
        return { success: true as const };
        });
    } catch (error) {
        return { success: false as const, error: error instanceof Error ? error.message : 'Unable to record sale. Refresh the stock list and try again.' };
    }

    if (!result.success) return result;
    revalidatePath('/pharmacy/dashboard');
    revalidatePath('/pharmacies');
    return { success: true as const };
}

export async function searchPharmacyAvailability(medicineInput: string, cityInput: string) {
    const userSession = await getServerSession(authOptions);
    if (!userSession?.user || userSession.user.role !== 'patient') {
        return { success: false as const, error: 'Sign in as a patient to check pharmacy availability.', data: [] };
    }
    await ensurePharmacySchema();
    const medicine = medicineInput.trim().slice(0, 120);
    const city = cityInput.trim().slice(0, 100);
    if (medicine.length < 2) return { success: false as const, error: 'Enter at least two letters of the medicine name.', data: [] };
    const rows = await db.select({
        id: pharmacyStock.id,
        medicineName: pharmacyStock.medicineName,
        strength: pharmacyStock.strength,
        form: pharmacyStock.form,
        batchNumber: pharmacyStock.batchNumber,
        expiryDate: pharmacyStock.expiryDate,
        updatedAt: pharmacyStock.updatedAt,
        pharmacyName: pharmacyAccounts.pharmacyName,
        phone: pharmacyAccounts.phone,
        address: pharmacyAccounts.address,
        city: pharmacyAccounts.city,
    }).from(pharmacyStock)
        .innerJoin(pharmacyAccounts, eq(pharmacyStock.pharmacyId, pharmacyAccounts.id))
        .where(and(
            eq(pharmacyAccounts.status, 'approved'),
            sql`${pharmacyStock.quantity} > 0`,
            gte(pharmacyStock.expiryDate, new Date().toISOString().slice(0, 10)),
            ...(city ? [sql`LOWER(${pharmacyAccounts.city}) LIKE ${`%${city.toLowerCase()}%`}`] : []),
        ))
        .orderBy(asc(pharmacyStock.id));
    const filteredRows = rows.filter(row => row.medicineName.toLowerCase().includes(medicine.toLowerCase()))
        .sort((a, b) => a.city.localeCompare(b.city) || a.pharmacyName.localeCompare(b.pharmacyName))
        .slice(0, 100);
    return { success: true as const, data: filteredRows.map(row => ({
        ...row,
        availability: 'Reported available',
        updatedAt: row.updatedAt?.toISOString() ?? null,
    })) };
}

export async function getMyPharmacyStockAudit() {
    const session = await getPharmacySession();
    if (!session) return [];
    const rows = await db.select({
        id: pharmacyStockAudit.id,
        action: pharmacyStockAudit.action,
        medicineName: pharmacyStockAudit.medicineName,
        strength: pharmacyStockAudit.strength,
        form: pharmacyStockAudit.form,
        batchNumber: pharmacyStockAudit.batchNumber,
        expiryDate: pharmacyStockAudit.expiryDate,
        quantityBefore: pharmacyStockAudit.quantityBefore,
        quantityAfter: pharmacyStockAudit.quantityAfter,
        quantityDelta: pharmacyStockAudit.quantityDelta,
        eventAt: pharmacyStockAudit.eventAt,
    }).from(pharmacyStockAudit).where(eq(pharmacyStockAudit.pharmacyId, session.id))
        .orderBy(sql`${pharmacyStockAudit.eventAt} DESC`).limit(100);
    return rows.map(row => ({ ...row, eventAt: row.eventAt?.toISOString() ?? null }));
}

export async function getPharmacyApplicationsForAdmin() {
    if (!await checkAdminSession()) return [];
    await ensurePharmacySchema();
    const rows = await db.select({
        id: pharmacyAccounts.id, pharmacyName: pharmacyAccounts.pharmacyName, contactName: pharmacyAccounts.contactName,
        email: pharmacyAccounts.email, phone: pharmacyAccounts.phone, address: pharmacyAccounts.address,
        city: pharmacyAccounts.city, licenseNumber: pharmacyAccounts.licenseNumber, status: pharmacyAccounts.status,
        createdAt: pharmacyAccounts.createdAt,
    }).from(pharmacyAccounts).orderBy(asc(pharmacyAccounts.status));
    return rows.sort((a, b) => a.status.localeCompare(b.status) || a.pharmacyName.localeCompare(b.pharmacyName));
}

export async function reviewPharmacyApplication(pharmacyId: string, status: 'approved' | 'rejected' | 'disabled') {
    if (!await checkAdminSession()) return { success: false as const, error: 'Unauthorized.' };
    await ensurePharmacySchema();
    if (!['approved', 'rejected', 'disabled'].includes(status)) return { success: false as const, error: 'Invalid pharmacy status.' };
    await db.update(pharmacyAccounts).set({ status, reviewedAt: new Date() }).where(eq(pharmacyAccounts.id, pharmacyId));
    revalidatePath('/admin/dashboard');
    revalidatePath('/pharmacy/dashboard');
    revalidatePath('/pharmacies');
    return { success: true as const };
}
