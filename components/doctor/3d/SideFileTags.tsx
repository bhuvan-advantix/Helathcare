'use client';

import { useState } from 'react';
import { AlertCircle, Activity, HeartPulse } from 'lucide-react';

interface SideFileTagItem {
    id: string;
    label: string;
    accent: string;
    badgeBg: string;
    icon: React.ReactNode;
    content: React.ReactNode;
}

interface SideFileTagsProps {
    allergies?: string[] | string | null;
    pastSurgeries?: string[] | string | null;
    lifestyle?: string | null;
}

export default function SideFileTags({ allergies, pastSurgeries, lifestyle }: SideFileTagsProps) {
    const [activeId, setActiveId] = useState<string | null>(null);

    const allergyList = Array.isArray(allergies)
        ? allergies.filter(Boolean)
        : typeof allergies === 'string' && allergies.trim() && allergies.toLowerCase() !== 'none'
          ? allergies.split(',').map(s => s.trim()).filter(Boolean)
          : [];

    const surgeryList = Array.isArray(pastSurgeries)
        ? pastSurgeries.filter(Boolean)
        : typeof pastSurgeries === 'string' && pastSurgeries.trim() && pastSurgeries.toLowerCase() !== 'none'
          ? pastSurgeries.split(',').map(s => s.trim()).filter(Boolean)
          : [];

    const lifestyleList =
        typeof lifestyle === 'string' && lifestyle.trim() && lifestyle !== 'undefined' && lifestyle.toLowerCase() !== 'none'
            ? lifestyle.split(',').map(s => s.trim()).filter(Boolean)
            : [];

    const items: SideFileTagItem[] = [
        {
            id: 'allergies',
            label: 'Allergies',
            accent: 'from-rose-500 to-red-500',
            badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
            icon: <AlertCircle className="w-4 h-4" />,
            content: allergyList.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                    {allergyList.map((a, i) => (
                        <span key={i} className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            {a}
                        </span>
                    ))}
                </div>
            ) : (
                <p className="text-xs italic text-slate-400">No known allergies recorded.</p>
            ),
        },
        {
            id: 'surgeries',
            label: 'Surgeries',
            accent: 'from-sky-500 to-blue-500',
            badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',
            icon: <Activity className="w-4 h-4" />,
            content: surgeryList.length > 0 ? (
                <ul className="space-y-1.5">
                    {surgeryList.map((s, i) => (
                        <li key={i} className="text-xs font-semibold text-slate-700 bg-sky-50/70 border border-sky-100 rounded-lg px-2.5 py-1.5">
                            {s}
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-xs italic text-slate-400">No past surgeries recorded.</p>
            ),
        },
        {
            id: 'lifestyle',
            label: 'Lifestyle',
            accent: 'from-teal-500 to-emerald-500',
            badgeBg: 'bg-teal-50 text-teal-700 border-teal-200',
            icon: <HeartPulse className="w-4 h-4" />,
            content: lifestyleList.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                    {lifestyleList.map((l, i) => (
                        <span key={i} className="px-2.5 py-1 rounded-full text-xs font-bold bg-teal-50 text-teal-700 border border-teal-200">
                            {l}
                        </span>
                    ))}
                </div>
            ) : (
                <p className="text-xs italic text-slate-400">No lifestyle details recorded.</p>
            ),
        },
    ];

    return (
        <div
            onMouseLeave={() => setActiveId(null)}
            className="flex flex-wrap sm:flex-col gap-2.5 relative z-30"
        >
            {items.map((item) => {
                const isOpen = activeId === item.id;
                return (
                    <div
                        key={item.id}
                        onMouseEnter={() => setActiveId(item.id)}
                        className="relative"
                        style={{ perspective: '800px' }}
                    >
                        {/* Vertical File Side Tag */}
                        <button
                            type="button"
                            onClick={() => setActiveId(prev => (prev === item.id ? null : item.id))}
                            className={`flex items-center gap-2 px-3 py-2.5 rounded-xl bg-gradient-to-r ${item.accent} text-white font-black text-xs shadow-md transition-transform duration-300 ${
                                isOpen ? 'scale-105 shadow-lg' : 'hover:scale-105'
                            }`}
                        >
                            {item.icon}
                            <span className="uppercase tracking-wider">{item.label}</span>
                        </button>

                        {/* Spun-out card on hover / tap */}
                        {isOpen && (
                            <div
                                style={{
                                    transformOrigin: 'left center',
                                    animation: 'fadeInUp 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                                }}
                                className="sm:absolute sm:left-full sm:top-0 sm:ml-3 mt-2 sm:mt-0 w-64 rounded-2xl bg-white/95 backdrop-blur-sm border border-slate-200 shadow-2xl p-4 z-50"
                            >
                                <div className="flex items-center gap-2 mb-2.5 pb-2 border-b border-slate-100">
                                    <span className={`w-7 h-7 rounded-lg border flex items-center justify-center ${item.badgeBg}`}>
                                        {item.icon}
                                    </span>
                                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
                                        {item.label}
                                    </h4>
                                </div>
                                {item.content}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
