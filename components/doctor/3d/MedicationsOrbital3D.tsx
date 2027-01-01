'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Pill, Pencil, Square, RotateCcw, EyeOff, X } from 'lucide-react';

interface MedicationsOrbital3DProps {
    medications: any[];
    patientId: string;
    isLoadingId: string | null;
    onAction: (med: any, action: 'stop' | 'restart' | 'hide') => void;
    onEdit: (med: any) => void;
}

const CAPSULE_THEMES = [
    { left: 'from-purple-500 to-violet-600', right: 'from-white to-purple-50', ring: 'border-purple-200', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
    { left: 'from-teal-500 to-emerald-600', right: 'from-white to-teal-50', ring: 'border-teal-200', badge: 'bg-teal-50 text-teal-700 border-teal-200' },
    { left: 'from-sky-500 to-blue-600', right: 'from-white to-sky-50', ring: 'border-sky-200', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
    { left: 'from-rose-500 to-pink-600', right: 'from-white to-rose-50', ring: 'border-rose-200', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
    { left: 'from-amber-500 to-orange-600', right: 'from-white to-amber-50', ring: 'border-amber-200', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
];

export default function MedicationsOrbital3D({
    medications,
    patientId,
    isLoadingId,
    onAction,
    onEdit,
}: MedicationsOrbital3DProps) {
    const [activeIndex, setActiveIndex] = useState(0);
    const [selectedMed, setSelectedMed] = useState<any | null>(null);
    const dragStartX = useRef<number | null>(null);

    const total = medications.length;
    const goPrev = () => setActiveIndex(prev => Math.max(0, prev - 1));
    const goNext = () => setActiveIndex(prev => Math.min(total - 1, prev + 1));

    const handlePointerDown = (e: React.PointerEvent) => {
        dragStartX.current = e.clientX;
    };

    const handlePointerUp = (e: React.PointerEvent) => {
        if (dragStartX.current === null) return;
        const dx = e.clientX - dragStartX.current;
        dragStartX.current = null;
        if (dx > 40) goPrev();
        else if (dx < -40) goNext();
    };

    return (
        <div className="w-full">
            {/* Header */}
            <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                    <Pill className="w-5 h-5 text-purple-600" />
                    <h2 className="text-sm sm:text-base font-black text-slate-900">
                        Current Medications
                    </h2>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                        {total}
                    </span>
                </div>
                <Link
                    href={`/doctor/consultation/${patientId}?tab=meds`}
                    className="text-xs font-bold text-purple-600 hover:text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-3 py-1.5 rounded-full transition-colors"
                >
                    + Prescribe New
                </Link>
            </div>

            {total > 0 ? (
                <div className="relative">
                    {/* 3D Rotatable Tablet Stage */}
                    <div
                        onPointerDown={handlePointerDown}
                        onPointerUp={handlePointerUp}
                        style={{ perspective: '1000px' }}
                        className="relative h-[155px] sm:h-[180px] flex items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing"
                    >
                        {medications.map((med, index) => {
                            const offset = index - activeIndex;
                            if (Math.abs(offset) > 1) return null;

                            const isActive = offset === 0;
                            const isHidden = med.status === 'Hidden';
                            const isStopped = med.status === 'Stopped' || med.status === 'Completed';
                            const theme = CAPSULE_THEMES[index % CAPSULE_THEMES.length];
                            const rotateY = offset * -34;
                            const translateX = offset * 115;
                            const translateZ = isActive ? 35 : -70;
                            const scale = isActive ? 1 : 0.78;

                            return (
                                <button
                                    key={med.id}
                                    type="button"
                                    onClick={() => {
                                        if (isActive) setSelectedMed(med);
                                        else setActiveIndex(index);
                                    }}
                                    style={{
                                        transform: `translateX(${translateX}px) translateZ(${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                                        opacity: isActive ? (isHidden ? 0.6 : 1) : 0.4,
                                        zIndex: isActive ? 30 : 10,
                                        transition: 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease',
                                        boxShadow: isActive
                                            ? 'inset 0 3px 6px rgba(255,255,255,0.7), inset 0 -5px 10px rgba(15,23,42,0.12), 0 22px 40px -12px rgba(15,23,42,0.28)'
                                            : 'inset 0 2px 4px rgba(255,255,255,0.6), 0 10px 20px -8px rgba(15,23,42,0.18)',
                                    }}
                                    className={`absolute w-[235px] sm:w-[300px] h-[106px] sm:h-[114px] rounded-full border-2 border-white flex overflow-hidden cursor-pointer ${
                                        isLoadingId === med.id ? 'opacity-50 pointer-events-none' : ''
                                    }`}
                                >
                                    {/* Left colored half of the 3D capsule */}
                                    <div className={`w-[36%] h-full bg-gradient-to-br ${theme.left} flex flex-col items-center justify-center p-3 text-white relative`}>
                                        <div className="absolute top-2 left-4 right-4 h-3 rounded-full bg-white/30 blur-[2px]" />
                                        <Pill className="w-7 h-7 drop-shadow-sm" />
                                        <span className="text-[9px] font-black uppercase tracking-widest mt-1.5 bg-white/20 px-2 py-0.5 rounded-full">
                                            {med.status || 'Active'}
                                        </span>
                                    </div>

                                    {/* Right white glossy half of the 3D capsule */}
                                    <div className={`w-[64%] h-full bg-gradient-to-b ${theme.right} flex flex-col justify-center px-4 text-left min-w-0 relative`}>
                                        <div className="absolute top-2 left-3 right-6 h-2.5 rounded-full bg-white/80 blur-[1px]" />
                                        <h4 className={`text-sm font-black truncate ${isHidden ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                                            {med.name}
                                        </h4>
                                        <p className="text-[11px] font-bold text-slate-500 truncate mt-1">
                                            {med.dosage || '--'} • {med.frequency || '--'}
                                        </p>
                                        {isActive && (
                                            <span className={`mt-2 self-start text-[10px] font-black px-2 py-0.5 rounded-full border ${
                                                isStopped ? 'bg-slate-100 text-slate-500 border-slate-200' : theme.badge
                                            }`}>
                                                Tap for options
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Controls */}
                    {total > 1 && (
                        <div className="flex items-center justify-center gap-3 mt-1">
                            <button
                                type="button"
                                onClick={goPrev}
                                disabled={activeIndex === 0}
                                aria-label="Previous medication"
                                className="w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-purple-400 text-slate-600 flex items-center justify-center disabled:opacity-35 shadow-sm"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <div className="flex items-center gap-1.5">
                                {medications.map((m, idx) => (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setActiveIndex(idx)}
                                        aria-label={`View ${m.name}`}
                                        className={`h-2 rounded-full transition-all ${
                                            idx === activeIndex ? 'w-5 bg-purple-600' : 'w-2 bg-slate-300'
                                        }`}
                                    />
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={goNext}
                                disabled={activeIndex === total - 1}
                                aria-label="Next medication"
                                className="w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-purple-400 text-slate-600 flex items-center justify-center disabled:opacity-35 shadow-sm"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    )}

                    {/* Medication Action Popup */}
                    {selectedMed && (
                        <div
                            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
                            onClick={() => setSelectedMed(null)}
                        >
                            <div
                                className="relative w-full max-w-sm rounded-3xl bg-white border border-slate-200 shadow-2xl p-5"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <button
                                    type="button"
                                    onClick={() => setSelectedMed(null)}
                                    aria-label="Close"
                                    className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
                                >
                                    <X className="w-4 h-4" />
                                </button>

                                <div className="flex items-center gap-3 mb-4 pr-8">
                                    <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 flex items-center justify-center shrink-0">
                                        <Pill className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-base font-black text-slate-900 truncate">{selectedMed.name}</h3>
                                        <p className="text-xs font-semibold text-slate-500">
                                            {selectedMed.dosage} • {selectedMed.frequency}
                                        </p>
                                    </div>
                                </div>

                                {selectedMed.purpose && (
                                    <p className="text-xs font-medium text-slate-600 bg-slate-50 rounded-xl p-3 mb-4">
                                        <span className="font-bold text-slate-800">Purpose:</span> {selectedMed.purpose}
                                    </p>
                                )}

                                <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const med = selectedMed;
                                            setSelectedMed(null);
                                            onEdit(med);
                                        }}
                                        className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black transition-colors"
                                    >
                                        <Pencil className="w-3.5 h-3.5" />
                                        Edit
                                    </button>

                                    {selectedMed.status === 'Active' ? (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const med = selectedMed;
                                                setSelectedMed(null);
                                                onAction(med, 'stop');
                                            }}
                                            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-black transition-colors"
                                        >
                                            <Square className="w-3.5 h-3.5" />
                                            Stop
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const med = selectedMed;
                                                setSelectedMed(null);
                                                onAction(med, 'restart');
                                            }}
                                            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-black transition-colors"
                                        >
                                            <RotateCcw className="w-3.5 h-3.5" />
                                            Restart
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => {
                                            const med = selectedMed;
                                            setSelectedMed(null);
                                            onAction(med, 'hide');
                                        }}
                                        className="col-span-2 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 text-xs font-black transition-colors"
                                    >
                                        <EyeOff className="w-3.5 h-3.5" />
                                        Hide Medication
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                <div className="text-center py-10 rounded-2xl bg-slate-50 border border-dashed border-slate-200">
                    <Pill className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-500">No active medications prescribed.</p>
                </div>
            )}
        </div>
    );
}
