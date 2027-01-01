'use client';

import { useState, useRef } from 'react';
import { ChevronUp, ChevronDown, Stethoscope, Calendar, Pill, FileText, X } from 'lucide-react';

interface ConsultationOrbitalRing3DProps {
    consultations: any[];
}

export default function ConsultationOrbitalRing3D({ consultations }: ConsultationOrbitalRing3DProps) {
    const [activeIndex, setActiveIndex] = useState(0);
    const [openDetailId, setOpenDetailId] = useState<string | null>(null);
    const wheelLockRef = useRef<number>(0);

    const total = consultations.length;
    if (total === 0) return null;

    const goPrev = () => setActiveIndex(prev => Math.max(0, prev - 1));
    const goNext = () => setActiveIndex(prev => Math.min(total - 1, prev + 1));

    const handleWheel = (e: React.WheelEvent) => {
        if (total <= 1 || openDetailId) return;
        const now = Date.now();
        if (now - wheelLockRef.current < 260) return;
        if (Math.abs(e.deltaY) < 12) return;
        e.preventDefault();
        wheelLockRef.current = now;
        if (e.deltaY > 0) goNext();
        else goPrev();
    };

    const activeConsult = consultations[activeIndex];
    const isDetailOpen = openDetailId === activeConsult?.id;

    return (
        <div
            onWheel={handleWheel}
            className="relative w-full bg-gradient-to-br from-[#F4F6F9] via-[#EDF2F7] to-[#E6EEF2] px-4 sm:px-6 py-6 overflow-hidden select-none"
        >
            {/* Main vertical semi-ring stage */}
            <div className="relative mx-auto max-w-2xl flex items-center gap-3 sm:gap-4">
                {/* 3D Orbital Semi-Ring */}
                <div
                    className="relative flex-1 h-[240px] sm:h-[260px] flex items-center justify-center"
                    style={{ perspective: '1000px' }}
                >
                    {consultations.map((c, index) => {
                        const offset = index - activeIndex;
                        const isActive = offset === 0;
                        const isVisible = Math.abs(offset) <= 1;
                        if (!isVisible) return null;

                        const dateObj = c.date ? new Date(c.date) : null;
                        const formattedDate = dateObj
                            ? dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                            : c.date || 'Visit';
                        const medCount = c.prescribedMeds?.length || 0;
                        const diagnosis = Array.isArray(c.diagnoses) && c.diagnoses.length > 0
                            ? c.diagnoses.join(', ')
                            : c.diagnosis || 'General Consultation';

                        const rotateX = offset * -36;
                        const translateY = offset * 88;
                        const translateZ = isActive ? 40 : -90;
                        const scale = isActive ? 1 : 0.86;
                        const opacity = isActive ? 1 : 0.42;

                        return (
                            <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                    if (isActive) {
                                        setOpenDetailId(prev => (prev === c.id ? null : c.id));
                                    } else {
                                        setActiveIndex(index);
                                        setOpenDetailId(null);
                                    }
                                }}
                                style={{
                                    transform: `translateY(${translateY}px) translateZ(${translateZ}px) rotateX(${rotateX}deg) scale(${scale})`,
                                    opacity,
                                    zIndex: isActive ? 30 : 10,
                                    transition: 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms ease, box-shadow 360ms ease',
                                    boxShadow: isActive
                                        ? 'inset 0 2px 3px rgba(255,255,255,0.98), 0 20px 40px -12px rgba(13,148,136,0.28), 0 4px 12px rgba(15,23,42,0.1)'
                                        : 'inset 0 1px 2px rgba(255,255,255,0.85), 0 8px 20px -8px rgba(15,23,42,0.14)',
                                }}
                                className={`absolute w-full text-left rounded-2xl bg-gradient-to-b from-white/95 via-white/90 to-slate-50/90 border ${
                                    isActive ? 'border-teal-300/90' : 'border-white'
                                } p-4 sm:p-5 cursor-pointer`}
                            >
                                <div className="flex items-center gap-3.5 sm:gap-4">
                                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-500 to-teal-700 text-white shadow-md shadow-teal-200 flex flex-col items-center justify-center shrink-0">
                                        <span className="text-[10px] font-black uppercase tracking-wider text-teal-100 leading-none">
                                            {dateObj ? dateObj.toLocaleDateString('en-GB', { month: 'short' }) : 'VST'}
                                        </span>
                                        <span className="text-xl font-black leading-tight">
                                            {dateObj ? dateObj.getDate() : index + 1}
                                        </span>
                                        <span className="text-[9px] font-bold text-teal-200 leading-none">
                                            {dateObj ? dateObj.getFullYear() : ''}
                                        </span>
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-teal-700 bg-teal-50 border border-teal-100 px-2 py-0.5 rounded-full">
                                                Visit {index + 1} of {total}
                                            </span>
                                            <span className="text-[11px] font-semibold text-slate-400 truncate">
                                                {formattedDate}
                                            </span>
                                        </div>
                                        <h3 className="text-sm sm:text-base font-black text-slate-900 truncate mt-1">
                                            {diagnosis}
                                        </h3>
                                        <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] font-semibold text-slate-500">
                                            <span className="flex items-center gap-1">
                                                <Stethoscope className="w-3.5 h-3.5 text-teal-600" />
                                                {c.doctorName ? `Dr. ${String(c.doctorName).replace(/^dr\.\s*/i, '')}` : 'Doctor'}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <Pill className="w-3.5 h-3.5 text-sky-600" />
                                                {medCount} {medCount === 1 ? 'Med' : 'Meds'}
                                            </span>
                                        </div>
                                    </div>

                                    {isActive && (
                                        <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-600 text-white text-[10px] font-bold shrink-0">
                                            {isDetailOpen ? 'Hide' : 'Details'}
                                        </span>
                                    )}
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Vertical Up / Down Controls */}
                {total > 1 && (
                    <div className="flex flex-col items-center gap-2 shrink-0 z-40">
                        <button
                            type="button"
                            onClick={goPrev}
                            disabled={activeIndex === 0}
                            aria-label="Previous consultation"
                            className="w-9 h-9 rounded-full bg-white/90 border border-slate-200 hover:border-teal-400 hover:text-teal-600 text-slate-600 shadow-sm flex items-center justify-center transition-colors disabled:opacity-35 disabled:pointer-events-none"
                        >
                            <ChevronUp className="w-4 h-4" />
                        </button>
                        <div className="flex flex-col items-center gap-1.5 py-1">
                            {consultations.map((c, idx) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => {
                                        setActiveIndex(idx);
                                        setOpenDetailId(null);
                                    }}
                                    aria-label={`Go to visit ${idx + 1}`}
                                    className={`w-2 rounded-full transition-all ${
                                        idx === activeIndex ? 'h-5 bg-teal-600' : 'h-2 bg-slate-300 hover:bg-slate-400'
                                    }`}
                                />
                            ))}
                        </div>
                        <button
                            type="button"
                            onClick={goNext}
                            disabled={activeIndex === total - 1}
                            aria-label="Next consultation"
                            className="w-9 h-9 rounded-full bg-white/90 border border-slate-200 hover:border-teal-400 hover:text-teal-600 text-slate-600 shadow-sm flex items-center justify-center transition-colors disabled:opacity-35 disabled:pointer-events-none"
                        >
                            <ChevronDown className="w-4 h-4" />
                        </button>
                    </div>
                )}
            </div>

            {/* Expandable Inner Details Panel for the Active Visit */}
            {isDetailOpen && activeConsult && (
                <div className="mx-auto max-w-2xl mt-5 rounded-2xl bg-white/95 border border-teal-200 shadow-lg p-4 sm:p-5 select-text">
                    <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-teal-600" />
                            <h4 className="text-sm font-black text-slate-900">Visit Details</h4>
                        </div>
                        <button
                            type="button"
                            onClick={() => setOpenDetailId(null)}
                            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                            title="Close details"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="space-y-3 text-xs sm:text-sm text-slate-700">
                        {activeConsult.date && (
                            <p className="flex items-center gap-2 font-medium text-slate-600">
                                <Calendar className="w-4 h-4 text-teal-600" />
                                {new Date(activeConsult.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}
                            </p>
                        )}
                        {activeConsult.notes && (
                            <div>
                                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">Clinical Notes</p>
                                <p className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-slate-700 whitespace-pre-wrap">
                                    {activeConsult.notes}
                                </p>
                            </div>
                        )}
                        {Array.isArray(activeConsult.prescribedMeds) && activeConsult.prescribedMeds.length > 0 && (
                            <div>
                                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">Prescribed Medications</p>
                                <ul className="space-y-1.5">
                                    {activeConsult.prescribedMeds.map((m: any, i: number) => (
                                        <li key={i} className="flex items-center gap-2 bg-sky-50/70 border border-sky-100 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800">
                                            <Pill className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                            <span>{typeof m === 'string' ? m : `${m.name || 'Medication'}${m.dosage ? ` — ${m.dosage}` : ''}${m.frequency ? ` (${m.frequency})` : ''}`}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <p className="text-center text-[11px] font-medium text-slate-400 mt-4">
                Scroll wheel or use arrows to rotate visits · Click center card for details
            </p>
        </div>
    );
}
