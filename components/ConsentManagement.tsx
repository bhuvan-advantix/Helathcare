"use client";

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { approveConsent, getMyConsents, rejectConsent, revokeConsent } from '@/app/actions/consent';

type Consent = Awaited<ReturnType<typeof getMyConsents>> extends { data: infer T } ? T extends Array<infer R> ? R : never : never;
export default function ConsentManagement() {
    const [consents, setConsents] = useState<Consent[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');

    async function refresh() {
        setLoading(true);
        const result = await getMyConsents();
        if (result.success) setConsents(result.data as Consent[]);
        else setMessage(result.error);
        setLoading(false);
    }

    useEffect(() => { void refresh(); }, []);

    async function run(action: (id: string) => Promise<{ success: boolean; error?: string }>, id: string) {
        setBusy(true); setMessage('');
        const result = await action(id);
        setMessage(result.success ? 'Consent updated.' : result.error || 'Unable to update consent.');
        if (result.success) await refresh();
        setBusy(false);
    }

    return (
        <div className="space-y-8">
            <section className="rounded-3xl bg-gradient-to-r from-teal-700 to-cyan-700 p-7 text-white shadow-lg">
                <div className="flex items-start gap-4"><ShieldCheck className="mt-1 h-8 w-8" /><div><p className="text-sm font-semibold uppercase tracking-widest text-teal-100">Patient privacy</p><h1 className="mt-1 text-3xl font-black">Data sharing & consent</h1><p className="mt-2 max-w-2xl text-sm text-teal-50">Review and control which healthcare parties can access selected health data. Every approval, rejection, and revocation is recorded in the ABDM consent and audit tables.</p></div></div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
                Healthcare providers create requests from the patient’s provider profile. This page is only for your decision: approve, reject, or revoke access.
            </section>

            {message && <p className="rounded-xl bg-teal-50 p-3 text-sm font-semibold text-teal-800">{message}</p>}
            <section className="space-y-4"><h2 className="text-xl font-bold text-slate-900">Consent history</h2>{loading ? <div className="flex items-center gap-2 text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div> : consents.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">No consent records yet.</div> : consents.map((consent) => <article key={consent.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-slate-400">{consent.requesterType}{consent.requesterId ? ` · ${consent.requesterId}` : ''}</p><h3 className="mt-1 text-lg font-bold text-slate-900">{consent.purpose}</h3><p className="mt-1 text-sm text-slate-500">{(consent.dataCategories as string[]).join(', ')}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase text-slate-700">{consent.status}</span></div><div className="mt-4 flex flex-wrap gap-2">{consent.status === 'requested' && <><button disabled={busy} onClick={() => void run(approveConsent, consent.id)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white"><CheckCircle2 className="h-4 w-4" />Approve</button><button disabled={busy} onClick={() => void run(rejectConsent, consent.id)} className="inline-flex items-center gap-1 rounded-lg bg-slate-200 px-3 py-2 text-sm font-bold text-slate-700"><XCircle className="h-4 w-4" />Reject</button></>}{consent.status === 'granted' && <button disabled={busy} onClick={() => void run(revokeConsent, consent.id)} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">Revoke access</button>}</div></article>)}</section>
        </div>
    );
}
