'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { AlertTriangle, Boxes, CheckCircle2, Clock3, History, LayoutDashboard, LogOut, PackagePlus, Pill, RefreshCw, Search, ShoppingCart, Trash2, X } from 'lucide-react';
import SessionTimeoutGuard from '@/components/SessionTimeoutGuard';
import { deletePharmacyStock, getMyPharmacyStock, getMyPharmacyStockAudit, markPharmacyStockOut, pharmacyLogout, recordPharmacySale, savePharmacyStock } from '@/app/actions/pharmacy';

interface StockRow { id: string; medicineName: string; strength: string; form: string; batchNumber: string; expiryDate: string; quantity: number; updatedAt: Date | string | null; }
interface AuditRow { id: string; action: string; medicineName: string; strength: string; batchNumber: string; quantityBefore: number | null; quantityAfter: number | null; quantityDelta: number | null; eventAt: string | null; }
interface PharmacySession { id: string; pharmacyName: string; }

export default function PharmacyDashboard({ session, initialStock, initialAudit }: { session: PharmacySession; initialStock: StockRow[]; initialAudit: AuditRow[] }) {
    const router = useRouter();
    const [rows, setRows] = useState(initialStock);
    const [auditRows, setAuditRows] = useState(initialAudit);
    const [pending, startTransition] = useTransition();
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    const [saleTarget, setSaleTarget] = useState<StockRow | null>(null);
    const [saleQuantity, setSaleQuantity] = useState('1');
    const [stockQuery, setStockQuery] = useState('');
    const [activePage, setActivePage] = useState<'dashboard' | 'stock' | 'history'>('dashboard');

    function save(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const targetForm = event.currentTarget;
        const form = new FormData(targetForm);
        const medicineName = String(form.get('medicineName') || '').trim();
        const strength = String(form.get('strength') || '').trim();
        const batchNumber = String(form.get('batchNumber') || '').trim();
        const expiryDate = String(form.get('expiryDate') || '').trim();
        const quantity = Number(form.get('quantity'));
        setError(''); setMessage('');
        startTransition(async () => {
            const result = await savePharmacyStock({ medicineName, strength, form: String(form.get('form') || ''), batchNumber, expiryDate, quantity });
            if (!result.success) { setError(result.error || 'Unable to save stock.'); return; }
            targetForm.reset();
            setMessage(`Saved ${medicineName}${strength ? ` · ${strength}` : ''} · Batch ${batchNumber} · Expires ${expiryDate} · Quantity ${quantity}.`);
            setRows(await getMyPharmacyStock());
            setAuditRows(await getMyPharmacyStockAudit());
            router.refresh();
        });
    }

    function remove(row: StockRow) {
        startTransition(async () => {
            setError(''); setMessage('');
            const result = await deletePharmacyStock(row.id);
            if (!result.success) { setError(result.error || 'Unable to remove listing.'); return; }
            setRows(current => current.filter(item => item.id !== row.id));
            setAuditRows(await getMyPharmacyStockAudit());
            setMessage('Medicine listing removed.');
        });
    }

    function markOutOfStock(row: StockRow) {
        startTransition(async () => {
            setError(''); setMessage('');
            const result = await markPharmacyStockOut(row.id);
            if (!result.success) { setError(result.error || 'Unable to update this batch.'); return; }
            setRows(current => current.map(item => item.id === row.id ? { ...item, quantity: 0, updatedAt: new Date() } : item));
            setAuditRows(await getMyPharmacyStockAudit());
            setMessage(`${row.medicineName}${row.strength ? ` · ${row.strength}` : ''}, batch ${row.batchNumber}, marked out of stock.`);
        });
    }

    function submitSale(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!saleTarget) return;
        const quantity = Number(saleQuantity);
        startTransition(async () => {
            setError(''); setMessage('');
            const result = await recordPharmacySale({
                medicineName: saleTarget.medicineName,
                strength: saleTarget.strength,
                form: saleTarget.form,
                quantity,
            });
            if (!result.success) { setError(result.error || 'Unable to record sale.'); return; }
            setRows(await getMyPharmacyStock());
            setAuditRows(await getMyPharmacyStockAudit());
            setMessage(`Recorded sale of ${quantity} ${saleTarget.medicineName}${saleTarget.strength ? ` · ${saleTarget.strength}` : ''}. Earliest-expiry stock was deducted first.`);
            setSaleTarget(null);
            setSaleQuantity('1');
        });
    }

    function logout() {
        startTransition(async () => { await pharmacyLogout(); router.push('/pharmacy'); router.refresh(); });
    }

    async function refreshStock() {
        setRefreshing(true);
        setError('');
        try {
            const [currentStock, currentAudit] = await Promise.all([getMyPharmacyStock(), getMyPharmacyStockAudit()]);
            setRows(currentStock);
            setAuditRows(currentAudit);
            setMessage('Stock list refreshed.');
        } catch {
            setError('Unable to refresh stock. Please try again.');
        } finally {
            setRefreshing(false);
        }
    }

    const today = new Date().toISOString().slice(0, 10);
    const currentLots = rows.filter(row => row.expiryDate && row.expiryDate >= today && row.quantity > 0);
    const totalsByMedicine = new Map<string, { label: string; quantity: number }>();
    for (const row of currentLots) {
        const key = `${row.medicineName.toLowerCase()}|${row.strength.toLowerCase()}|${row.form.toLowerCase()}`;
        const label = [row.medicineName, row.strength, row.form].filter(Boolean).join(' · ');
        const current = totalsByMedicine.get(key);
        totalsByMedicine.set(key, { label, quantity: (current?.quantity || 0) + row.quantity });
    }
    const lowStock = [...totalsByMedicine.values()].filter(item => item.quantity < 10);
    const staleCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const staleLots = currentLots.filter(row => !row.updatedAt || new Date(row.updatedAt).getTime() < staleCutoff);
    const totalAvailableUnits = currentLots.reduce((total, row) => total + row.quantity, 0);
    const filteredRows = rows.filter(row => [row.medicineName, row.strength, row.form, row.batchNumber, row.expiryDate]
        .some(value => value.toLowerCase().includes(stockQuery.trim().toLowerCase())));

    return <main className="min-h-screen bg-slate-50">
        <SessionTimeoutGuard storageKey="niraiva_pharmacy_last_activity" onLogout={async () => { await pharmacyLogout(); router.push('/pharmacy'); }} />
        <header className="sticky top-0 z-20 border-b-2 border-slate-100 bg-white shadow-sm">
            <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:min-h-16 sm:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                    <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl shadow-sm sm:h-10 sm:w-10"><Image src="/Nrivaa Logo.jpeg" alt="NiraivaHealth logo" fill className="object-cover" sizes="(max-width: 640px) 36px, 40px" /></div>
                    <div className="min-w-0"><h1 className="truncate text-sm font-black leading-none text-slate-900 sm:text-base">NiraivaHealth</h1><p className="mt-1 max-w-[170px] truncate text-[9px] font-black uppercase tracking-widest text-teal-600 sm:max-w-none sm:text-[10px]">{session.pharmacyName}</p></div>
                </div>
                <nav aria-label="Pharmacy sections" className="order-3 grid w-full grid-cols-3 gap-1 border-t border-slate-100 pt-2 sm:order-none sm:flex sm:w-auto sm:border-0 sm:pt-0">
                    {([
                        { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
                        { id: 'stock', label: 'Stock', Icon: Boxes },
                        { id: 'history', label: 'History', Icon: History },
                    ] as const).map(({ id, label, Icon }) => <button key={id} type="button" aria-current={activePage === id ? 'page' : undefined} onClick={() => setActivePage(id)} className={`flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-all sm:px-4 ${activePage === id ? 'bg-teal-50 text-teal-700 ring-1 ring-teal-200' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}><Icon className="h-4 w-4" />{label}</button>)}
                </nav>
                <button type="button" disabled={pending} onClick={() => setShowLogoutConfirm(true)} className="flex items-center gap-1.5 rounded-xl border-2 border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-60 sm:px-4 sm:py-2 sm:text-sm"><LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" /><span>Logout</span></button>
            </div>
        </header>
        {message && <div role="status" aria-live="polite" className="fixed left-1/2 top-20 z-40 flex w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 items-start gap-2 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 shadow-lg">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="flex-1">{message}</p>
            <button type="button" onClick={() => setMessage('')} aria-label="Dismiss notification" className="rounded-md p-0.5 text-emerald-700 hover:bg-emerald-100"><X className="h-4 w-4" /></button>
        </div>}
        {showLogoutConfirm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !pending) setShowLogoutConfirm(false); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="pharmacy-logout-title" className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl">
                <h2 id="pharmacy-logout-title" className="mb-1 text-lg font-black text-slate-900">Confirm Logout</h2>
                <p className="mb-5 text-sm text-slate-500">Are you sure you want to log out of the Pharmacy Portal?</p>
                <div className="flex gap-3">
                    <button type="button" disabled={pending} onClick={() => setShowLogoutConfirm(false)} className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
                    <button type="button" disabled={pending} onClick={logout} className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50">{pending ? 'Logging out…' : 'Log Out'}</button>
                </div>
            </section>
        </div>}
        {saleTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !pending) setSaleTarget(null); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="pharmacy-sale-title" className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
                <div className="mb-4 flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><ShoppingCart className="h-5 w-5" /></div><div><h2 id="pharmacy-sale-title" className="font-black text-slate-900">Record medicine sale</h2><p className="text-xs text-slate-500">{saleTarget.medicineName}{saleTarget.strength ? ` · ${saleTarget.strength}` : ''}</p></div></div>
                <form onSubmit={submitSale}>
                    <label className="block text-xs font-black uppercase tracking-wider text-slate-600">Quantity sold<input type="number" min="1" step="1" max="1000000" required autoFocus value={saleQuantity} onChange={event => setSaleQuantity(event.target.value)} className="mt-1.5 w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-bold outline-none focus:border-teal-500" /></label>
                    <p className="mt-3 text-xs leading-relaxed text-slate-500">The sale is deducted from this medicine’s unexpired batches in earliest-expiry order.</p>
                    {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p>}
                    <div className="mt-5 flex gap-3"><button type="button" disabled={pending} onClick={() => setSaleTarget(null)} className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel</button><button disabled={pending} className="flex-1 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-black text-white hover:bg-teal-700 disabled:opacity-50">{pending ? 'Recording…' : 'Record sale'}</button></div>
                </form>
            </section>
        </div>}
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6 sm:py-9">
            <section className="rounded-2xl bg-gradient-to-r from-teal-600 to-teal-500 p-5 text-white sm:p-6">
                <h1 className="text-lg font-black sm:text-xl">{activePage === 'dashboard' ? `Welcome, ${session.pharmacyName}` : activePage === 'stock' ? 'Manage pharmacy stock' : 'Stock history'}</h1>
                <p className="mt-1 text-xs font-medium leading-relaxed text-teal-100 sm:text-sm">{activePage === 'dashboard' ? 'Review your current inventory and stock alerts.' : activePage === 'stock' ? 'Add batches, find saved stock, and record sales.' : 'Review stock edits, sales, removals, and out-of-stock changes.'}</p>
            </section>

            {activePage === 'dashboard' && <>
                <section className="grid gap-3 sm:grid-cols-3">
                    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Saved batches</p><p className="mt-2 text-2xl font-black text-slate-900">{rows.length}</p></article>
                    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Available units</p><p className="mt-2 text-2xl font-black text-teal-700">{totalAvailableUnits}</p></article>
                    <article className="rounded-2xl border border-red-200 bg-red-50 p-4 shadow-sm"><p className="text-xs font-bold uppercase tracking-wide text-red-700">Low-stock medicines</p><p className="mt-2 text-2xl font-black text-red-800">{lowStock.length}</p></article>
                </section>
                {lowStock.length > 0 && <section role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900"><div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" /><div><p className="text-sm font-black">Low stock alert · below 10 units</p><p className="mt-1 text-xs leading-relaxed">{lowStock.map(item => `${item.label}: ${item.quantity}`).join(' · ')}</p></div></div></section>}
                {staleLots.length > 0 && <section role="status" className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sky-900"><div className="flex items-start gap-3"><Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" /><div><p className="text-sm font-black">Please review stock availability</p><p className="mt-1 text-xs leading-relaxed">{staleLots.length} in-stock batch{staleLots.length === 1 ? ' has' : 'es have'} not been updated for 7 days. Confirm the quantity or record a sale so patients see current availability.</p></div></div></section>}
            </>}

            {activePage === 'stock' && <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-5 flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600"><PackagePlus className="h-5 w-5" /></div><div><h2 className="font-black text-slate-900">Add or update medicine</h2><p className="text-xs text-slate-500">Matching medicine, strength, form, batch, and expiry updates the existing lot.</p></div></div>
                <form onSubmit={save} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_0.7fr_0.7fr_0.9fr_1fr_0.55fr_auto] lg:items-end">
                    <label className="text-xs font-black text-slate-600">Medicine name<input name="medicineName" required maxLength={120} placeholder="e.g. Paracetamol" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-teal-500" /></label>
                    <label className="text-xs font-black text-slate-600">Strength<input name="strength" maxLength={60} placeholder="500 mg" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-teal-500" /></label>
                    <label className="text-xs font-black text-slate-600">Form<input name="form" maxLength={60} placeholder="Tablet" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-teal-500" /></label>
                    <label className="text-xs font-black text-slate-600">Batch / lot<input name="batchNumber" required maxLength={80} placeholder="Batch number" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-teal-500" /></label>
                    <label className="text-xs font-black text-slate-600">Expiry date<input name="expiryDate" type="date" required className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-teal-500" /></label>
                    <label className="text-xs font-black text-slate-600">Quantity<input name="quantity" type="number" min="0" max="1000000" step="1" required className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-teal-500" /></label>
                    <button disabled={pending} className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-black text-white hover:bg-teal-700 disabled:opacity-60">{pending ? 'Saving…' : 'Save stock'}</button>
                </form>
                {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p>}
            </section>}

            {activePage === 'stock' && <section id="pharmacy-stock-list" className="scroll-mt-20 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                    <div><h2 className="font-black text-slate-900">Your saved stock</h2><p className="text-xs text-slate-500">{filteredRows.length} of {rows.length} batch listings</p></div>
                    <div className="flex w-full gap-2 sm:w-auto">
                        <label className="relative min-w-0 flex-1 sm:w-72"><span className="sr-only">Search saved stock</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={stockQuery} onChange={event => setStockQuery(event.target.value)} placeholder="Search medicine, strength, or batch" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-teal-500" /></label>
                        <button type="button" disabled={refreshing || pending} onClick={refreshStock} className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-teal-700 hover:bg-teal-50 disabled:cursor-wait disabled:opacity-60"><RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />{refreshing ? 'Refreshing…' : 'Refresh'}</button>
                    </div>
                </div>
                {rows.length === 0 ? <div className="px-5 py-14 text-center"><Pill className="mx-auto mb-3 h-10 w-10 text-slate-200" /><p className="font-bold text-slate-600">No medicines listed yet</p><p className="mt-1 text-xs text-slate-400">Add stock above to appear in patient availability search.</p></div>
                    : filteredRows.length === 0 ? <div className="px-5 py-12 text-center"><Search className="mx-auto mb-3 h-8 w-8 text-slate-300" /><p className="font-bold text-slate-600">No stock matches “{stockQuery}”</p><p className="mt-1 text-xs text-slate-400">Try a medicine name, strength, or batch number.</p></div>
                    : <div className="overflow-x-auto"><table className="min-w-[980px] w-full text-left"><thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3 sm:px-7">Medicine</th><th className="px-4 py-3">Batch / expiry</th><th className="px-4 py-3">Quantity</th><th className="px-4 py-3">Last updated</th><th className="px-5 py-3 text-right sm:px-7">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredRows.map(row => <tr key={row.id} className="align-middle hover:bg-slate-50/70"><td className="px-5 py-4 sm:px-7"><p className="font-black text-slate-900">{row.medicineName}{row.strength ? ` · ${row.strength}` : ''}</p><p className="text-xs text-slate-500">{row.form || 'Form not specified'}</p></td><td className="px-4 py-4 text-xs text-slate-600"><p>Batch {row.batchNumber}</p><p className="mt-1 text-slate-400">Expires {row.expiryDate || 'not recorded'}</p></td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.quantity > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{row.quantity > 0 ? `${row.quantity} in stock` : 'Out of stock'}</span></td><td className="px-4 py-4 text-xs text-slate-500">{row.updatedAt ? new Date(row.updatedAt).toLocaleString('en-IN') : '—'}</td><td className="px-5 py-4 sm:px-7"><div className="flex justify-end gap-2">{row.quantity > 0 && <><button type="button" disabled={pending} onClick={() => { setSaleTarget(row); setSaleQuantity('1'); setError(''); }} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-bold text-teal-700 hover:bg-teal-100 disabled:opacity-50"><ShoppingCart className="h-3.5 w-3.5" />Record sale</button><button type="button" disabled={pending} onClick={() => markOutOfStock(row)} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700 hover:bg-amber-100 disabled:opacity-50">Out of stock</button></>}<button type="button" disabled={pending} onClick={() => remove(row)} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-100 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />Remove</button></div></td></tr>)}</tbody></table></div>}
            </section>}
            {activePage === 'history' && <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 px-5 py-4 sm:px-7"><h2 className="font-black text-slate-900">Recent stock activity</h2><p className="text-xs text-slate-500">Audit history for stock updates, sales, removals, and out-of-stock changes.</p></div>
                {auditRows.length === 0 ? <p className="px-5 py-6 text-sm text-slate-500 sm:px-7">Stock activity will appear here after a change.</p> : <div className="divide-y divide-slate-100">{auditRows.slice(0, 20).map(item => <div key={item.id} className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-7"><div><p className="font-bold text-slate-800">{item.medicineName}{item.strength ? ` · ${item.strength}` : ''} · Batch {item.batchNumber}</p><p className="text-xs text-slate-500">{({ stock_saved: 'Stock saved or updated', sale_recorded: 'Sale recorded', marked_out_of_stock: 'Marked out of stock', listing_removed: 'Listing removed', initial_stock_snapshot: 'Initial stock snapshot' } as Record<string, string>)[item.action] || item.action}{item.quantityDelta !== null ? ` · Quantity change ${item.quantityDelta > 0 ? '+' : ''}${item.quantityDelta}` : item.action === 'initial_stock_snapshot' && item.quantityAfter !== null ? ` · Starting quantity ${item.quantityAfter}` : ''}</p></div><time className="text-xs text-slate-400">{item.eventAt ? new Date(item.eventAt).toLocaleString('en-IN') : 'Time unavailable'}</time></div>)}</div>}
            </section>}
            {activePage === 'stock' && <p className="px-2 text-center text-xs text-slate-400">Availability is pharmacy-reported and can change. Patients are asked to confirm before travelling.</p>}
        </div>
    </main>;
}
