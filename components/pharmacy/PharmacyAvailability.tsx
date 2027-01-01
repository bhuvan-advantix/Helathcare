'use client';

import { useState, useTransition } from 'react';
import { MapPin, Pill, Search, Store } from 'lucide-react';
import { searchPharmacyAvailability } from '@/app/actions/pharmacy';

interface Result { id: string; medicineName: string; strength: string; form: string; batchNumber: string; expiryDate: string; updatedAt: string | null; pharmacyName: string; city: string; address: string; phone: string; availability: string; }

export default function PharmacyAvailability({ initialMedicine = '' }: { initialMedicine?: string }) {
    const [medicine, setMedicine] = useState(initialMedicine);
    const [city, setCity] = useState('');
    const [results, setResults] = useState<Result[]>([]);
    const [searched, setSearched] = useState(false);
    const [error, setError] = useState('');
    const [pending, startTransition] = useTransition();

    function search(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError(''); setSearched(true);
        startTransition(async () => {
            const response = await searchPharmacyAvailability(medicine, city);
            if (!response.success) { setError(response.error); setResults([]); return; }
            setResults(response.data as Result[]);
        });
    }

    return <main className="mx-auto min-h-[calc(100vh-5rem)] max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="overflow-hidden rounded-3xl border border-teal-100 bg-white shadow-sm">
            <div className="bg-gradient-to-r from-teal-600 to-teal-500 p-6 text-white sm:p-9">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15"><Pill className="h-5 w-5" /></div>
                <h1 className="text-2xl font-black sm:text-3xl">Find medicine availability</h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-teal-50">Search stock reported by approved pharmacies. Availability can change, so contact the pharmacy before travelling.</p>
            </div>
            <form onSubmit={search} className="grid gap-3 p-5 sm:grid-cols-[1fr_0.8fr_auto] sm:p-7 sm:items-end">
                <label className="text-xs font-black uppercase tracking-wider text-slate-600">Medicine name<input value={medicine} onChange={e => setMedicine(e.target.value)} required minLength={2} maxLength={120} placeholder="Search prescribed medicine" className="mt-1.5 w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-sm font-semibold normal-case tracking-normal outline-none focus:border-teal-500" /></label>
                <label className="text-xs font-black uppercase tracking-wider text-slate-600">City<input value={city} onChange={e => setCity(e.target.value)} maxLength={100} placeholder="Optional city filter" className="mt-1.5 w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-sm font-semibold normal-case tracking-normal outline-none focus:border-teal-500" /></label>
                <button disabled={pending} className="flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-black text-white hover:bg-teal-700 disabled:opacity-60"><Search className="h-4 w-4" />{pending ? 'Searching…' : 'Search'}</button>
            </form>
        </section>

        {error && <p role="alert" className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">{error}</p>}
        {searched && !pending && !error && <section className="mt-6 space-y-3">
            <div className="flex items-center justify-between"><h2 className="text-lg font-black text-slate-900">Approved pharmacy results</h2><span className="text-xs font-bold text-slate-500">{results.length} found</span></div>
            {results.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center"><Store className="mx-auto mb-3 h-9 w-9 text-slate-300" /><p className="font-bold text-slate-600">No pharmacies reported this medicine in stock.</p><p className="mt-1 text-xs text-slate-400">Try another medicine spelling or remove the city filter.</p></div> : results.map(result => <article key={result.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-6">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-black text-slate-900">{result.pharmacyName}</h3><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-700">Reported available</span></div><p className="mt-1 font-bold text-teal-700">{result.medicineName}{result.strength ? ` · ${result.strength}` : ''}{result.form ? ` · ${result.form}` : ''}</p><p className="mt-2 text-xs font-semibold text-slate-600">Batch {result.batchNumber} · Expires {result.expiryDate}</p><p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5 shrink-0" />{result.address}, {result.city}</p><p className="mt-1 text-xs text-slate-500">Last updated: {result.updatedAt ? new Date(result.updatedAt).toLocaleString('en-IN') : 'date unavailable'}</p><p className="mt-1 text-xs font-semibold text-amber-700">Please call to confirm current availability before travelling.</p></div>
                <a href={`tel:${result.phone.replace(/[^+\d]/g, '')}`} className="mt-4 inline-flex shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-black text-teal-700 hover:bg-teal-100 sm:mt-0">Call to confirm · {result.phone}</a>
            </article>)}
        </section>}
    </main>;
}
