'use client';

import Image from 'next/image';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, LockKeyhole, Mail, MapPin, Pill, Store } from 'lucide-react';
import { applyForPharmacy, pharmacyLogin } from '@/app/actions/pharmacy';

const inputClass = 'w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-teal-500 focus:bg-white';

export default function PharmacyAccess() {
    const [mode, setMode] = useState<'login' | 'apply'>('login');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [pending, startTransition] = useTransition();
    const router = useRouter();

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError(''); setMessage('');
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
            if (mode === 'login') {
                const result = await pharmacyLogin(String(form.get('email') || ''), String(form.get('password') || ''));
                if (!result.success) { setError(result.error || 'Unable to sign in.'); return; }
                router.push('/pharmacy/dashboard');
                router.refresh();
                return;
            }
            const result = await applyForPharmacy({
                pharmacyName: String(form.get('pharmacyName') || ''), contactName: String(form.get('contactName') || ''),
                email: String(form.get('email') || ''), password: String(form.get('password') || ''),
                phone: String(form.get('phone') || ''), address: String(form.get('address') || ''),
                city: String(form.get('city') || ''), licenseNumber: String(form.get('licenseNumber') || ''),
            });
            if (!result.success) { setError(result.error || 'Unable to submit application.'); return; }
            setMessage('Application submitted. You can sign in after an administrator approves it.');
            setMode('login');
        });
    }

    return <main className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[0.9fr_1.1fr]">
        <section className="relative hidden min-h-screen overflow-hidden bg-gradient-to-br from-teal-600 via-teal-500 to-emerald-500 p-12 text-white lg:flex lg:flex-col lg:justify-between">
            <div className="absolute -right-20 -top-24 h-80 w-80 rounded-full bg-white/10" />
            <div className="relative flex items-center gap-3">
                <div className="relative h-12 w-12 overflow-hidden rounded-2xl bg-white"><Image src="/Nrivaa Logo.jpeg" alt="NiraivaHealth" fill className="object-cover" sizes="48px" /></div>
                <div><p className="text-xl font-black">NiraivaHealth</p><p className="text-xs font-bold uppercase tracking-widest text-teal-100">Pharmacy Partner</p></div>
            </div>
            <div className="relative max-w-lg">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15"><Pill className="h-7 w-7" /></div>
                <h1 className="text-4xl font-black leading-tight">Keep medicine availability up to date.</h1>
                <p className="mt-4 text-base leading-relaxed text-teal-100">Approved pharmacy partners can share current stock availability with patients in their area.</p>
                <div className="mt-8 space-y-3 text-sm font-semibold text-teal-50">
                    <p className="flex items-center gap-3"><Building2 className="h-4 w-4" /> Pharmacy details reviewed by an administrator</p>
                    <p className="flex items-center gap-3"><Store className="h-4 w-4" /> Manage your own stock listings</p>
                    <p className="flex items-center gap-3"><MapPin className="h-4 w-4" /> Patients can search by medicine and city</p>
                </div>
            </div>
            <p className="relative text-xs font-semibold text-teal-100">Stock availability is provided by the pharmacy and may change.</p>
        </section>

        <section className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-8">
            <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
                <div className="mb-7 flex items-center gap-3 lg:hidden"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-600"><Pill className="h-5 w-5" /></div><div><p className="font-black text-slate-900">NiraivaHealth</p><p className="text-[10px] font-black uppercase tracking-widest text-teal-600">Pharmacy Portal</p></div></div>
                <div className="mb-6">
                    <h2 className="text-2xl font-black text-slate-900">{mode === 'login' ? 'Pharmacy sign in' : 'Apply as a pharmacy'}</h2>
                    <p className="mt-1 text-sm text-slate-500">{mode === 'login' ? 'Sign in to manage your pharmacy stock.' : 'Submit your pharmacy details for administrator review.'}</p>
                </div>
                <form onSubmit={submit} className="space-y-4">
                    {mode === 'apply' && <>
                        <label className="block text-xs font-black uppercase tracking-wider text-slate-600">Pharmacy name<input name="pharmacyName" required maxLength={120} className={`${inputClass} mt-1.5`} placeholder="e.g. Green Cross Pharmacy" /></label>
                        <label className="block text-xs font-black uppercase tracking-wider text-slate-600">Owner or contact person<input name="contactName" required maxLength={120} className={`${inputClass} mt-1.5`} placeholder="Full name" /></label>
                    </>}
                    <label className="block text-xs font-black uppercase tracking-wider text-slate-600">Email<div className="relative mt-1.5"><Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input name="email" type="email" autoComplete="email" required className={`${inputClass} pl-10`} placeholder="pharmacy@example.com" /></div></label>
                    {mode === 'apply' && <>
                        <label className="block text-xs font-black uppercase tracking-wider text-slate-600">Phone<input name="phone" type="tel" required maxLength={30} className={`${inputClass} mt-1.5`} /></label>
                        <label className="block text-xs font-black uppercase tracking-wider text-slate-600">Address<input name="address" required maxLength={240} className={`${inputClass} mt-1.5`} /></label>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <label className="block text-xs font-black uppercase tracking-wider text-slate-600">City<input name="city" required maxLength={100} className={`${inputClass} mt-1.5`} /></label>
                            <label className="block text-xs font-black uppercase tracking-wider text-slate-600">Pharmacy license number<input name="licenseNumber" required maxLength={100} className={`${inputClass} mt-1.5`} /></label>
                        </div>
                    </>}
                    <label className="block text-xs font-black uppercase tracking-wider text-slate-600">Password<div className="relative mt-1.5"><LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'apply' ? 10 : 1} className={`${inputClass} pl-10`} /></div>{mode === 'apply' && <span className="mt-1 block normal-case tracking-normal text-slate-400">Use at least 10 characters.</span>}</label>
                    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p>}
                    {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">{message}</p>}
                    <button disabled={pending} className="w-full rounded-xl bg-teal-600 px-4 py-3.5 text-sm font-black text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60">{pending ? 'Please wait…' : mode === 'login' ? 'Sign in to pharmacy' : 'Submit application'}</button>
                </form>
                <div className="mt-5 border-t border-slate-100 pt-5 text-center text-sm">
                    {mode === 'login' ? (
                        <p className="text-slate-500">No account? <button type="button" onClick={() => { setMode('apply'); setError(''); setMessage(''); }} className="font-black text-teal-600 hover:text-teal-700">Sign up</button></p>
                    ) : (
                        <p className="text-slate-500">Already have an account? <button type="button" onClick={() => { setMode('login'); setError(''); setMessage(''); }} className="font-black text-teal-600 hover:text-teal-700">Sign in</button></p>
                    )}
                </div>
                <p className="mt-5 text-center text-xs leading-relaxed text-slate-400">Only approved pharmacies can publish availability. Patients should confirm stock with the pharmacy before travelling.</p>
            </div>
        </section>
    </main>;
}
