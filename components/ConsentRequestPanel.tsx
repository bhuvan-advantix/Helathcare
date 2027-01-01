"use client";

import { useEffect, useState } from 'react';
import { FileKey2, Loader2 } from 'lucide-react';
import { createProviderConsent, getProviderConsents } from '@/app/actions/consent';

const categories = ['Patient', 'DiagnosticReport', 'Observation', 'MedicationRequest', 'MedicationStatement', 'AllergyIntolerance', 'Encounter', 'DocumentReference'];

export default function ConsentRequestPanel({ patientId }: { patientId: string }) {
    const [rows, setRows] = useState<any[]>([]);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');

    async function refresh() {
        const result = await getProviderConsents(patientId);
        if (result.success) setRows(result.data);
    }
    useEffect(() => { void refresh(); }, [patientId]);

    async function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault(); setBusy(true); setMessage('');
        const form = new FormData(event.currentTarget);
        const result = await createProviderConsent({
            patientId,
            purpose: String(form.get('purpose') || ''),
            dataCategories: form.getAll('dataCategories').map(String),
            expiresAt: String(form.get('expiresAt') || ''),
        });
        setMessage(result.success ? 'Request sent. The patient must approve it.' : result.error);
        if (result.success) { event.currentTarget.reset(); await refresh(); }
        setBusy(false);
    }

    return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <div className="mb-4 flex items-center gap-2"><FileKey2 className="h-5 w-5 text-amber-700" /><h2 className="font-black text-slate-900">Request patient consent</h2></div>
        <p className="mb-4 text-sm text-slate-600">The patient will receive this request in their Data Sharing & Consent page. No health data is shared until the patient approves it.</p>
        <form onSubmit={submit} className="space-y-3">
            <input required name="purpose" placeholder="Purpose, for example: consultation and treatment" className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{categories.map(category => <label key={category} className="flex items-center gap-2.5 rounded-lg bg-white px-3 py-2 text-xs font-medium text-slate-700"><input type="checkbox" name="dataCategories" value={category} defaultChecked={category === 'Patient' || category === 'DiagnosticReport'} className="shrink-0" /><span>{category}</span></label>)}</div>
            <div className="flex flex-wrap items-end gap-3"><label className="text-xs font-bold text-slate-600">Expires on<input type="date" name="expiresAt" className="mt-1 block rounded-xl border border-slate-200 bg-white p-2.5 text-sm" /></label><button disabled={busy} className="rounded-xl bg-amber-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Sending…' : 'Send consent request'}</button></div>
        </form>
        {message && <p className="mt-3 text-sm font-bold text-amber-800">{message}</p>}
        {rows.length > 0 && <div className="mt-5 space-y-2"><p className="text-xs font-black uppercase tracking-wider text-slate-500">Your requests for this patient</p>{rows.map(row => <div key={row.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-white p-3 text-sm"><span>{row.purpose}</span><span className="font-bold uppercase text-slate-500">{row.status}</span></div>)}</div>}
    </section>;
}
