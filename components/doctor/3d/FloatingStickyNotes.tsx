'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, StickyNote, X, Calendar, Clock } from 'lucide-react';

interface FloatingStickyNotesProps {
    notes: any[];
}

export default function FloatingStickyNotes({ notes }: FloatingStickyNotesProps) {
    const [open, setOpen] = useState(true);
    const [index, setIndex] = useState(0);
    const [flipKey, setFlipKey] = useState(0);

    const total = notes?.length || 0;
    const note = total > 0 ? notes[index] : null;

    const flipTo = (nextIdx: number) => {
        setIndex(nextIdx);
        setFlipKey(k => k + 1);
    };

    if (!open) {
        return (
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="fixed right-4 bottom-6 z-40 flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-amber-300 hover:bg-amber-400 text-amber-950 font-black text-xs shadow-xl border border-amber-400/80 transition-transform hover:-translate-y-0.5"
                title="Open Private Clinical Notes"
            >
                <StickyNote className="w-4 h-4" />
                <span>Notes ({total})</span>
            </button>
        );
    }

    const noteDate = note?.createdAt ? new Date(note.createdAt) : null;
    const formattedDate = noteDate
        ? noteDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : '';
    const formattedTime = noteDate
        ? noteDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
        : '';

    return (
        <aside className="fixed right-3 sm:right-5 bottom-5 lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2 z-40 w-[260px] sm:w-[280px] select-none">
            {/* Stacked back pages for realistic sticky-note pad depth */}
            <div className="relative">
                <div className="absolute inset-0 translate-x-1.5 translate-y-1.5 rotate-2 rounded-xl bg-amber-200 border border-amber-300 shadow-md" />
                <div className="absolute inset-0 translate-x-0.5 translate-y-0.5 -rotate-1 rounded-xl bg-amber-100 border border-amber-200 shadow-sm" />

                {/* Front active sticky note */}
                <div
                    key={flipKey}
                    style={{
                        transformOrigin: 'top center',
                        animation: 'fadeInUp 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                    className="relative rounded-xl bg-gradient-to-b from-amber-200 via-amber-100 to-yellow-100 border border-amber-300 shadow-[0_18px_36px_-10px_rgba(120,53,15,0.28)] overflow-hidden"
                >
                    {/* Top tape / adhesive strip */}
                    <div className="bg-amber-300/80 px-3 py-2 flex items-center justify-between border-b border-amber-400/50">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <Lock className="w-3.5 h-3.5 text-amber-900 shrink-0" />
                            <span className="text-[10px] font-black uppercase tracking-wider text-amber-950 truncate">
                                Clinical Notes
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="p-0.5 rounded text-amber-900/70 hover:text-amber-950 hover:bg-amber-400/50"
                            title="Minimize sticky note"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    {/* Note body */}
                    <div className="p-3.5 min-h-[150px] max-h-[260px] overflow-y-auto select-text">
                        {note ? (
                            <>
                                <div className="mb-2 pb-2 border-b border-amber-300/60">
                                    <p className="text-xs font-black text-amber-950 truncate">{note.doctorName}</p>
                                    <div className="flex items-center gap-2 mt-1 text-[10px] font-bold text-amber-900/70">
                                        {formattedDate && (
                                            <span className="flex items-center gap-1">
                                                <Calendar className="w-3 h-3" />
                                                {formattedDate}
                                            </span>
                                        )}
                                        {formattedTime && (
                                            <span className="flex items-center gap-1">
                                                <Clock className="w-3 h-3" />
                                                {formattedTime}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <p className="text-xs text-amber-950 leading-relaxed whitespace-pre-wrap font-medium">
                                    {note.noteContent}
                                </p>
                            </>
                        ) : (
                            <p className="text-xs italic text-amber-900/70 text-center py-8">
                                No private clinical notes yet.
                            </p>
                        )}
                    </div>

                    {/* Flip controls */}
                    {total > 1 && (
                        <div className="px-3 py-2 bg-amber-200/60 border-t border-amber-300/60 flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => flipTo(Math.max(0, index - 1))}
                                disabled={index === 0}
                                className="flex items-center gap-0.5 text-[10px] font-black text-amber-950 disabled:opacity-35 hover:underline"
                            >
                                <ChevronLeft className="w-3.5 h-3.5" /> Prev
                            </button>
                            <span className="text-[10px] font-black text-amber-900">
                                {index + 1} / {total}
                            </span>
                            <button
                                type="button"
                                onClick={() => flipTo(Math.min(total - 1, index + 1))}
                                disabled={index === total - 1}
                                className="flex items-center gap-0.5 text-[10px] font-black text-amber-950 disabled:opacity-35 hover:underline"
                            >
                                Next <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </aside>
    );
}
