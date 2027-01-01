'use client';

import { useState } from 'react';
import Link from 'next/link';
import { FileKey2, User, Calendar, Phone, Ruler, Weight, UserPlus, MapPin, Stethoscope, ArrowUpRight, X } from 'lucide-react';
import ConsentRequestPanel from '@/components/ConsentRequestPanel';

interface FloatingActionCardsProps {
    patientId: string;
    patient: any;
    age?: number | string | null;
    hasFollowUp?: boolean;
}

export default function FloatingActionCards({ patientId, patient, age, hasFollowUp }: FloatingActionCardsProps) {
    const [hoveredCard, setHoveredCard] = useState<'consent' | 'details' | null>(null);

    const detailItems = [
        { label: 'Patient ID', icon: <User className="w-4 h-4 text-teal-600" />, value: patient.customId || '--' },
        { label: 'Gender', icon: <User className="w-4 h-4 text-teal-600" />, value: patient.gender || '--' },
        { label: 'Blood Group', icon: <User className="w-4 h-4 text-rose-500" />, value: patient.bloodGroup || '--' },
        { label: 'Date of Birth', icon: <Calendar className="w-4 h-4 text-teal-600" />, value: patient.dateOfBirth || 'N/A' },
        { label: 'Age', icon: <User className="w-4 h-4 text-teal-600" />, value: `${age || '--'} yrs` },
        { label: 'Contact', icon: <Phone className="w-4 h-4 text-teal-600" />, value: patient.phoneNumber || patient.contactNumber || '--' },
        { label: 'Marital Status', icon: <User className="w-4 h-4 text-teal-600" />, value: patient.maritalStatus || '--' },
        { label: 'Height', icon: <Ruler className="w-4 h-4 text-teal-600" />, value: patient.height || '--' },
        { label: 'Weight', icon: <Weight className="w-4 h-4 text-teal-600" />, value: patient.weight || '--' },
    ];

    return (
        <section
            className="relative mb-5 grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch"
            onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') setHoveredCard(null);
            }}
        >
            {/* 1. Patient Consent Rectangle Card */}
            <div
                onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setHoveredCard('consent');
                }}
                onClick={() => setHoveredCard(prev => (prev === 'consent' ? null : 'consent'))}
                className="relative"
            >
                <div className="animate-card-breathe h-full flex flex-col justify-between gap-3 p-5 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 shadow-sm cursor-pointer">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
                                <FileKey2 className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-base font-black text-slate-900 truncate">Patient Consent</p>
                                <p className="text-xs font-semibold text-amber-800/80 mt-0.5 truncate">
                                    Data-sharing access &amp; approvals
                                </p>
                            </div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-amber-600 shrink-0" />
                    </div>
                    <p className="text-xs font-semibold text-amber-900/75">
                        Hover to request consent or review existing approvals
                    </p>
                </div>

                {/* Hover-expanded full Consent card */}
                {hoveredCard === 'consent' && (
                    <div
                        style={{ animation: 'fadeInUp 260ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                        className="absolute left-0 top-0 w-full md:w-[560px] z-50 rounded-3xl bg-white border border-amber-200 shadow-2xl p-4 sm:p-5"
                    >
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setHoveredCard(null);
                            }}
                            aria-label="Close consent panel"
                            className="md:hidden absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
                        >
                            <X className="w-4 h-4" />
                        </button>
                        <ConsentRequestPanel patientId={patientId} />
                    </div>
                )}
            </div>

            {/* 2. Patient Details Rectangle Card (includes Start Consultation button inside) */}
            <div
                onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setHoveredCard('details');
                }}
                onClick={() => setHoveredCard(prev => (prev === 'details' ? null : 'details'))}
                className="relative"
            >
                <div className="animate-card-breathe h-full flex flex-col justify-between gap-3 p-5 rounded-2xl bg-gradient-to-br from-teal-50 to-sky-50 border border-teal-200 shadow-sm cursor-pointer">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm shrink-0 overflow-hidden border border-teal-200">
                                {patient.image ? (
                                    <img src={patient.image} alt={patient.name || 'Patient'} className="w-full h-full object-cover" />
                                ) : (
                                    <User className="w-5 h-5" />
                                )}
                            </div>
                            <div className="min-w-0">
                                <p className="text-base font-black text-slate-900 truncate">
                                    {patient.name || 'Patient Details'}
                                </p>
                                <p className="text-xs font-semibold text-teal-800/80 mt-0.5 truncate">
                                    {patient.customId || 'No ID'} · {patient.gender || '--'} · {patient.bloodGroup || '--'}
                                </p>
                            </div>
                        </div>

                        <Link
                            href={`/doctor/consultation/${patient.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black shadow-sm shrink-0 transition-colors"
                        >
                            {hasFollowUp ? <Calendar className="w-3.5 h-3.5" /> : <Stethoscope className="w-3.5 h-3.5" />}
                            <span>{hasFollowUp ? 'Follow-up' : 'Start Consultation'}</span>
                        </Link>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-semibold text-slate-700">
                        <span>DOB: {patient.dateOfBirth || 'N/A'}</span>
                        <span>Height: {patient.height || '--'}</span>
                        <span>Weight: {patient.weight || '--'}</span>
                    </div>
                </div>

                {/* Hover-expanded full Patient Details card */}
                {hoveredCard === 'details' && (
                    <div
                        style={{ animation: 'fadeInUp 260ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                        className="absolute right-0 top-0 w-full md:w-[560px] z-50 rounded-3xl bg-white border border-teal-200 shadow-2xl p-5 sm:p-6 space-y-5"
                    >
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setHoveredCard(null);
                            }}
                            aria-label="Close patient details"
                            className="md:hidden absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
                        >
                            <X className="w-4 h-4" />
                        </button>
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-11 h-11 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 overflow-hidden border border-teal-200">
                                    {patient.image ? (
                                        <img src={patient.image} alt={patient.name || 'Patient'} className="w-full h-full object-cover" />
                                    ) : (
                                        <User className="w-5 h-5" />
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-base sm:text-lg font-black text-slate-900 truncate">
                                        {patient.name || 'Patient Details'}
                                    </h3>
                                    <p className="text-xs font-semibold text-slate-500">Complete demographic &amp; contact details</p>
                                </div>
                            </div>

                            <Link
                                href={`/doctor/consultation/${patient.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black shadow-sm shrink-0 transition-colors"
                            >
                                {hasFollowUp ? <Calendar className="w-3.5 h-3.5" /> : <Stethoscope className="w-3.5 h-3.5" />}
                                <span>{hasFollowUp ? 'Follow-up' : 'Start Consultation'}</span>
                            </Link>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-4 bg-slate-50/80 p-4 rounded-2xl">
                            {detailItems.map(item => (
                                <div key={item.label} className="space-y-1">
                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{item.label}</p>
                                    <div className="flex items-center gap-1.5 text-slate-900 font-black text-xs sm:text-sm">
                                        {item.icon}
                                        <span className="truncate">{item.value}</span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div className="flex items-start gap-3 bg-slate-50/80 p-4 rounded-2xl">
                                <div className="p-1.5 bg-white rounded-lg shadow-sm shrink-0">
                                    <UserPlus className="w-4 h-4 text-teal-600" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Emergency Contact</p>
                                    <p className="text-xs sm:text-sm text-slate-900 font-black truncate">{patient.emergencyContactName || '--'}</p>
                                    {patient.emergencyContactPhone && (
                                        <p className="text-xs text-slate-500 font-bold mt-1">{patient.emergencyContactPhone}</p>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-start gap-3 bg-slate-50/80 p-4 rounded-2xl">
                                <div className="p-1.5 bg-white rounded-lg shadow-sm shrink-0">
                                    <MapPin className="w-4 h-4 text-teal-600" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Address</p>
                                    <p className="text-xs sm:text-sm text-slate-900 font-black leading-relaxed">
                                        {patient.address ? `${patient.address}${patient.city ? `, ${patient.city}` : ''}` : '--'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
