'use client';

import { useMemo, useState } from 'react';
import { Eye, Trash2, FileText, Calendar, X } from 'lucide-react';

export interface DoctorReportItem {
    id: string;
    fileName?: string | null;
    uploadedAt: string | Date;
    cloudinaryUrl?: string | null;
}

interface DoctorReportDrawer3DProps {
    reports: DoctorReportItem[];
    onDeleteReport: (id: string, fileName: string) => void;
}

const FILE_ACCENTS = [
    {
        glass: 'from-teal-500 via-teal-400 to-emerald-500',
        body: 'bg-white/75',
        edge: 'border-b-teal-600',
        badge: 'bg-teal-50 text-teal-700 border-teal-200',
        ring: 'ring-teal-500/40',
    },
    {
        glass: 'from-sky-500 via-sky-400 to-cyan-500',
        body: 'bg-white/75',
        edge: 'border-b-sky-600',
        badge: 'bg-sky-50 text-sky-700 border-sky-200',
        ring: 'ring-sky-500/40',
    },
    {
        glass: 'from-rose-500 via-rose-400 to-pink-500',
        body: 'bg-white/75',
        edge: 'border-b-rose-600',
        badge: 'bg-rose-50 text-rose-700 border-rose-200',
        ring: 'ring-rose-500/40',
    },
    {
        glass: 'from-violet-500 via-violet-400 to-indigo-500',
        body: 'bg-white/75',
        edge: 'border-b-violet-600',
        badge: 'bg-violet-50 text-violet-700 border-violet-200',
        ring: 'ring-violet-500/40',
    },
    {
        glass: 'from-amber-500 via-amber-400 to-orange-500',
        body: 'bg-white/75',
        edge: 'border-b-amber-600',
        badge: 'bg-amber-50 text-amber-700 border-amber-200',
        ring: 'ring-amber-500/40',
    },
];

export default function DoctorReportDrawer3D({ reports, onDeleteReport }: DoctorReportDrawer3DProps) {
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const [selectedId, setSelectedId] = useState<string | null>(null);

    // Oldest at the back (top), newest in front (bottom, closest to viewer)
    const orderedReports = useMemo(() => {
        return [...reports].sort(
            (a, b) => new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime()
        );
    }, [reports]);

    return (
        <div className="relative w-full bg-gradient-to-br from-teal-100/80 via-sky-50/90 to-indigo-100/80 p-4 sm:p-6 overflow-visible">
            {/* Vibrant ambient glow orbs so frosted glassmorphism stands out clearly */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -top-12 -left-12 w-56 h-56 rounded-full bg-teal-400/40 blur-3xl" />
                <div className="absolute -bottom-14 -right-10 w-64 h-64 rounded-full bg-sky-400/40 blur-3xl" />
                <div className="absolute top-1/3 right-1/4 w-48 h-48 rounded-full bg-violet-400/30 blur-3xl" />
                <div className="absolute bottom-1/4 left-1/4 w-44 h-44 rounded-full bg-rose-300/30 blur-3xl" />
            </div>

            {/* Crystal Glass Drawer Box */}
            <div style={{ perspective: '1100px' }} className="relative z-10 overflow-visible">
                <div
                    onMouseLeave={() => setHoveredId(null)}
                    className="relative mx-auto max-w-2xl rounded-2xl bg-white/45 backdrop-blur-sm border border-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.95),0_20px_44px_-12px_rgba(15,23,42,0.18)] px-3 sm:px-4 pt-4 sm:pt-5 pb-5 sm:pb-6 overflow-visible"
                >
                    {/* Drawer handle accent */}
                    <div className="mx-auto mb-4 w-16 h-1.5 rounded-full bg-slate-500/30 backdrop-blur-sm" />

                    {/* Fixed-height overlapping file slots — newest in front */}
                    <div className="flex flex-col -space-y-1 overflow-visible">
                        {orderedReports.map((report, index) => {
                            const isHovered = hoveredId === report.id && selectedId !== report.id;
                            const isSelected = selectedId === report.id;
                            const accent = FILE_ACCENTS[index % FILE_ACCENTS.length];
                            const dateStr = new Date(report.uploadedAt).toLocaleDateString('en-GB');
                            const title = report.fileName || 'Lab Report';
                            const reportUrl = report.cloudinaryUrl || `/labreports/${report.id}`;
                            const progress = orderedReports.length > 1 ? index / (orderedReports.length - 1) : 1;
                            const depthScale = 0.78 + progress * 0.22;

                            return (
                                <div
                                    key={report.id}
                                    onPointerEnter={(e) => {
                                        if (e.pointerType === 'mouse') setHoveredId(report.id);
                                    }}
                                    onPointerLeave={(e) => {
                                        if (e.pointerType === 'mouse') setHoveredId(prev => (prev === report.id ? null : prev));
                                    }}
                                    style={{
                                        perspective: '520px',
                                        zIndex: isSelected ? 60 : index + 1,
                                    }}
                                    className="relative h-12"
                                >
                                    {/* Frosted glass 3D folder */}
                                    <button
                                        type="button"
                                        onClick={() => setSelectedId(prev => (prev === report.id ? null : report.id))}
                                        aria-label={`Select ${title}`}
                                        style={{
                                            transform: isSelected
                                                ? `scale(${depthScale * 0.96}) rotateX(-24deg)`
                                                : isHovered
                                                  ? `translateY(-12px) scale(${depthScale}) rotateX(-24deg)`
                                                  : `scale(${depthScale}) rotateX(-24deg)`,
                                            opacity: isSelected ? 0.25 : 1,
                                            transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
                                            transformOrigin: 'center bottom',
                                        }}
                                        className={`w-full text-left block cursor-pointer select-none rounded-t-lg rounded-b-sm ${accent.body} backdrop-blur-[2px] border border-white shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_18px_-4px_rgba(15,23,42,0.18)] overflow-hidden`}
                                    >
                                        {/* Staggered crystal tab ear */}
                                        <div
                                            className="flex bg-white/40 pt-0.5"
                                            style={{
                                                paddingLeft: `${(index % 3) * 26 + 10}%`,
                                            }}
                                        >
                                            <div className={`h-2.5 w-16 sm:w-20 rounded-t-md bg-gradient-to-r ${accent.glass} border-t border-x border-white/70 flex items-center justify-center shadow-sm`}>
                                                <span className="w-6 sm:w-8 h-0.5 rounded-full bg-white/85" />
                                            </div>
                                        </div>
                                        {/* Crisp crystal folder lip */}
                                        <div className={`h-2 w-full bg-gradient-to-r ${accent.glass} border-t border-white/50`} />
                                        {/* Peeking crystal document paper edge */}
                                        <div className="h-6 w-full bg-white/80 px-3 sm:px-3.5 flex items-center justify-between border-t border-white">
                                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-700 truncate">
                                                {title}
                                            </span>
                                            <span className="font-mono text-[10px] font-semibold text-slate-500 shrink-0 ml-2">
                                                {dateStr}
                                            </span>
                                        </div>
                                        {/* Thick 3D crystal glass refraction edge */}
                                        <div className="h-2.5 w-full bg-gradient-to-b from-white/75 via-slate-200/75 to-slate-300/65 border-t border-white shadow-[inset_0_1px_2px_rgba(255,255,255,0.95)]" />
                                    </button>

                                    {/* Clicked / Tapped Frosted Glass Popup Card */}
                                    {isSelected && (
                                        <div
                                            style={{ transformOrigin: 'center center' }}
                                            className={`animate-file-pull absolute left-0 right-0 -top-6 z-50 rounded-xl bg-white/95 backdrop-blur-sm border border-white ring-1 ${accent.ring} shadow-[inset_0_1px_0_rgba(255,255,255,1),0_24px_48px_-12px_rgba(15,23,42,0.28)] overflow-hidden`}
                                        >
                                            <div className={`h-2 w-full bg-gradient-to-r ${accent.glass}`} />
                                            <div className="px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2.5 sm:gap-3 bg-white/70">
                                                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                                                    <div className={`w-9 h-9 rounded-lg border backdrop-blur-md flex items-center justify-center shrink-0 ${accent.badge}`}>
                                                        <FileText className="w-4 h-4" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                                                            {title}
                                                        </h4>
                                                        <p className="text-[11px] text-slate-600 font-medium flex items-center gap-1 mt-0.5">
                                                            <Calendar className="w-3 h-3" />
                                                            {dateStr}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <a
                                                        href={reportUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-teal-600/90 hover:bg-teal-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm backdrop-blur-sm"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        <span>View</span>
                                                    </a>
                                                    <button
                                                        type="button"
                                                        onClick={() => onDeleteReport(report.id, title)}
                                                        className="p-1.5 text-slate-600 hover:text-red-600 hover:bg-red-50/80 rounded-lg border border-white/80 bg-white/50 transition-colors"
                                                        title="Delete report"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedId(null)}
                                                        className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-white/70 rounded-lg transition-colors"
                                                        title="Close"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
