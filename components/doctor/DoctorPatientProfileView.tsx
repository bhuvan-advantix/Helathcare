"use client";

import { useState } from 'react';
import {
    User, Calendar, FileText, Activity, Pill,
    AlertTriangle, Mail, Phone, MapPin,
    ChevronRight, ArrowLeft, Weight, Ruler, Droplet, Heart, Stethoscope, Clock,
    Syringe, Briefcase, UserPlus, FileEdit, Eye, Play, Square, Ban, EyeOff, Edit2, X, Trash2, Loader2, ChevronDown, Lock, CheckCircle2,
    Search, Filter, ArrowRight, Brain, TrendingUp, TrendingDown, Minus, CalendarDays, Thermometer, Wind, Scale
} from 'lucide-react';
import { deleteLabReport } from '@/app/actions/labReports';
import DoctorReportDrawer3D from '@/components/doctor/3d/DoctorReportDrawer3D';
import ConsultationOrbitalRing3D from '@/components/doctor/3d/ConsultationOrbitalRing3D';
import FloatingStickyNotes from '@/components/doctor/3d/FloatingStickyNotes';
import SideFileTags from '@/components/doctor/3d/SideFileTags';
import MedicationsOrbital3D from '@/components/doctor/3d/MedicationsOrbital3D';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { stopMedication, restartMedication, hideMedication, updateMedication } from "@/app/actions/medications";
import CheckinHistorySection from "@/components/checkin/CheckinHistorySection";
import { buildOncologyBrief } from "@/lib/oncologyDemo";
import { DiagnosticMap, DiagnosticNode } from '@/components/DiagnosticMap';
import AIEarlyDetectionCard from '@/components/AIEarlyDetectionCard';
import { analyzePatientEarlyDetection } from '@/lib/aiEarlyDetection';


const FREQUENCIES = [
    { label: 'Once a day', multiplier: 1 },
    { label: 'Twice a day', multiplier: 2 },
    { label: 'Thrice a day', multiplier: 3 },
    { label: 'Four times a day', multiplier: 4 },
    { label: 'Every other day', multiplier: 0.5 },
    { label: 'Weekly', multiplier: 1 / 7 },
    { label: 'As needed (PRN)', multiplier: 0 }
];

export default function DoctorPatientProfileView({
    patient, doctor, reports, healthParams, timeline, medications, allergies, conditions, privateNotes, consultationHistory, staffVitals, diagnostics = []
}: any) {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'profile' | 'timeline' | 'diagnostic'>('profile');
    const [timelineFilter, setTimelineFilter] = useState('All');
    const [timelineSearch, setTimelineSearch] = useState('');
    const [selectedDiagId, setSelectedDiagId] = useState<string | null>(null);

    const activeDiagnostic = (diagnostics || []).find((d: any) => d.id === selectedDiagId) || (diagnostics || [])[0] || null;

    const [isLoading, setIsLoading] = useState<string | null>(null);
    const [editingMed, setEditingMed] = useState<any>(null);
    const [editForm, setEditForm] = useState({ name: '', dosage: '', frequency: '', purpose: '', durationDays: '' });
    const [deletingReportId, setDeletingReportId] = useState<string | null>(null);
    const [confirmDeleteReport, setConfirmDeleteReport] = useState<{ id: string; fileName: string } | null>(null);
    const [expandedConsultation, setExpandedConsultation] = useState<string | null>(null);
    const [isFreqDropdownOpen, setIsFreqDropdownOpen] = useState(false);

    const handleDeleteReport = (reportId: string, fileName: string) => {
        setConfirmDeleteReport({ id: reportId, fileName });
    };

    const confirmAndDelete = async () => {
        if (!confirmDeleteReport) return;
        const { id: reportId } = confirmDeleteReport;
        setDeletingReportId(reportId);
        setConfirmDeleteReport(null);
        try {
            const result = await deleteLabReport(reportId);
            if (result.success) {
                router.refresh();
            }
        } catch (error) {
            console.error(error);
        } finally {
            setDeletingReportId(null);
        }
    };

    const displayMedications = (() => {
        const meds = [...(medications || [])];
        // Sort: Active first, then Stopped, then Hidden
        const order: Record<string, number> = { Active: 0, Stopped: 1, Hidden: 2 };
        return meds.sort((a: any, b: any) => (order[a.status] ?? 3) - (order[b.status] ?? 3));
    })();

    // Helper: compute days remaining for a timed medication
    const getDaysRemaining = (med: any): number | null => {
        if (!med.durationDays || !med.startDate) return null;
        const start = new Date(med.startDate);
        start.setHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setDate(start.getDate() + med.durationDays);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diff = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        return diff;
    };

    // Medication Actions
    const handleMedAction = async (action: string, med: any) => {
        setIsLoading(med.id);
        try {
            if (action === 'stop') await stopMedication(med.id);
            if (action === 'resume') await restartMedication(med.id);
            if (action === 'hide') await hideMedication(med.id);
            if (action === 'unhide') await restartMedication(med.id);
            router.refresh();
        } catch (error) {
            console.error(error);
            alert("Failed to update medication");
        } finally {
            setIsLoading(null);
        }
    };

    const openEditModal = (med: any) => {
        setEditingMed(med);
        setEditForm({
            name: med.name,
            dosage: med.dosage || '',
            frequency: med.frequency || '',
            purpose: med.purpose || '',
            durationDays: med.durationDays ? String(med.durationDays) : ''
        });
    };

    const handleSaveEdit = async () => {
        if (!editingMed || !editForm.name.trim()) return;
        setIsLoading(editingMed.id + '-save');
        try {
            await updateMedication(patient.id, editingMed.id, {
                ...editForm,
                durationDays: editForm.durationDays ? parseInt(editForm.durationDays, 10) : null,
            });
            setEditingMed(null);
            router.refresh();
        } catch (error) {
            console.error(error);
            alert("Failed to save medication");
        } finally {
            setIsLoading(null);
        }
    };

    // Helper to calculate age from DOB
    const calculateAge = (dob: string) => {
        if (!dob) return patient.age || '--';
        const birthDate = new Date(dob);
        const today = new Date();
        let age = today.getFullYear() - birthDate.getFullYear();
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }
        return age;
    };

    const age = calculateAge(patient.dateOfBirth);

    // Does the current viewing doctor have a pending follow-up scheduled with this patient?
    const todayStr = new Date().toISOString().split('T')[0];
    const myPendingFollowUp = (consultationHistory || []).find(
        (c: any) => c.doctorId === doctor?.id && c.followUpDate && c.followUpDate >= todayStr
    );
    const hasFollowUp = !!myPendingFollowUp;
    const oncologyBrief = buildOncologyBrief({ patient, reports, healthParams, timeline, conditions });

    // Helper to get latest vital
    const getLatestVital = (name: string, altName?: string) => {
        const param = healthParams.find((p: any) =>
            p.parameterName.toLowerCase() === name.toLowerCase() ||
            (altName && p.parameterName.toLowerCase() === altName.toLowerCase())
        );
        return param ? param.value : '--';
    };

    // Helper to get unit
    const getVitalUnit = (name: string, altName?: string) => {
        const param = healthParams.find((p: any) =>
            p.parameterName.toLowerCase() === name.toLowerCase() ||
            (altName && p.parameterName.toLowerCase() === altName.toLowerCase())
        );
        return param ? param.unit : '';
    };

    // Helper to get allergy icon
    const getAllergySymbol = (allergy: string) => {
        const lower = allergy.toLowerCase();
        if (lower.includes('dust')) return '🤧';
        if (lower.includes('peanut') || lower.includes('nut')) return '🥜';
        if (lower.includes('milk') || lower.includes('lactose') || lower.includes('dairy')) return '🥛';
        if (lower.includes('egg')) return '🥚';
        if (lower.includes('fish') || lower.includes('seafood') || lower.includes('shellfish')) return '🦐';
        if (lower.includes('cat') || lower.includes('dog') || lower.includes('pet')) return '🐈';
        if (lower.includes('penicillin') || lower.includes('med') || lower.includes('drug') || lower.includes('antibiotic')) return '💊';
        if (lower.includes('pollen') || lower.includes('flower') || lower.includes('grass')) return '🌸';
        if (lower.includes('latex')) return '🧤';
        if (lower.includes('sun')) return '☀️';
        if (lower.includes('cold')) return '❄️';
        if (lower.includes('smoke')) return '💨';
        if (lower.includes('soy')) return '🫘';
        if (lower.includes('wheat') || lower.includes('gluten')) return '🌾';
        return '⚠️';
    };

    // Helper to get lifestyle icon
    const getLifestyleSymbol = (item: string) => {
        const lower = item.toLowerCase();
        if (lower.includes('smok') || lower.includes('cigar') || lower.includes('tobacco') || lower.includes('vape')) return '🚬';
        if (lower.includes('alcohol') || lower.includes('drink') || lower.includes('wine') || lower.includes('beer') || lower.includes('liquor')) return '🍷';
        if (lower.includes('exercis') || lower.includes('workout') || lower.includes('gym') || lower.includes('run') || lower.includes('activ')) return '🏃‍♂️';
        if (lower.includes('yoga') || lower.includes('meditat')) return '🧘‍♀️';
        if (lower.includes('diet') || lower.includes('vegan') || lower.includes('veg') || lower.includes('food')) return '🥗';
        if (lower.includes('sedentar') || lower.includes('sit')) return '🪑';
        if (lower.includes('sleep')) return '😴';
        if (lower.includes('stress')) return '🤯';
        if (lower.includes('water') || lower.includes('hydrat')) return '💧';
        return '🔹';
    };

    // Helper to get surgery icon
    const getSurgerySymbol = (surgery: string) => {
        const lower = surgery.toLowerCase();
        if (lower.includes('heart') || lower.includes('cardio') || lower.includes('bypass') || lower.includes('cabg') || lower.includes('valve')) return '🫀';
        if (lower.includes('brain') || lower.includes('neuro')) return '🧠';
        if (lower.includes('bone') || lower.includes('fracture') || lower.includes('ortho') || lower.includes('knee') || lower.includes('hip') || lower.includes('joint')) return '🦴';
        if (lower.includes('eye') || lower.includes('lasik') || lower.includes('vision') || lower.includes('cataract')) return '👁️';
        if (lower.includes('kidney') || lower.includes('renal')) return '🫘';
        if (lower.includes('tooth') || lower.includes('dental') || lower.includes('extract') || lower.includes('wisdom')) return '🦷';
        if (lower.includes('lung')) return '🫁';
        if (lower.includes('stomach') || lower.includes('gastric') || lower.includes('append') || lower.includes('hernia') || lower.includes('bowel') || lower.includes('colon')) return '🫄';
        if (lower.includes('skin') || lower.includes('plastic') || lower.includes('cosmetic')) return '🩹';
        if (lower.includes('c-section') || lower.includes('cesarean') || lower.includes('birth')) return '👶';
        if (lower.includes('liver')) return '🩸';
        if (lower.includes('spine') || lower.includes('back') || lower.includes('disc')) return '⚕️';
        if (lower.includes('tumor') || lower.includes('cancer') || lower.includes('oncology')) return '🎗️';
        return '🏥';
    };

    return (
        <div className="min-h-screen bg-slate-50/50 pb-20 font-sans">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6 animate-in fade-in duration-500">


                {/* ── AI Universal Early Screening Alert ── */}
                {(healthParams || []).length > 0 && (() => {
                    const earlyDetectionResult = analyzePatientEarlyDetection({
                        chronicConditions: patient?.chronicConditions,
                        lifestyle: patient?.lifestyle,
                        healthParameters: healthParams || [],
                        labReports: reports || [],
                        vitals: staffVitals || []
                    });

                    return (
                        <AIEarlyDetectionCard
                            data={earlyDetectionResult}
                            patientName={patient?.name || "Patient"}
                            isDoctorView={true}
                        />
                    );
                })()}

                {/* ── Sub-Navigation Tabs (Compact Sleek Segmented Control) ── */}

                <div className="flex justify-center my-2 sm:my-3">
                    <div className="bg-white/80 backdrop-blur-md p-1.5 rounded-full border border-slate-200/80 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.14)] flex flex-nowrap items-center justify-start sm:justify-center gap-1 sm:gap-1.5 max-w-full overflow-x-auto no-scrollbar">
                        <button
                            type="button"
                            onClick={() => setActiveTab('profile')}
                            className={`flex shrink-0 items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full font-black text-xs sm:text-sm transition-all duration-300 whitespace-nowrap ${
                                activeTab === 'profile'
                                    ? 'bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-md shadow-teal-500/25'
                                    : 'text-slate-600 hover:text-teal-700 hover:bg-teal-50/70'
                            }`}
                        >
                            <User className="w-4 h-4" />
                            Patient Profile
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab('timeline')}
                            className={`flex shrink-0 items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full font-black text-xs sm:text-sm transition-all duration-300 whitespace-nowrap ${
                                activeTab === 'timeline'
                                    ? 'bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-md shadow-teal-500/25'
                                    : 'text-slate-600 hover:text-teal-700 hover:bg-teal-50/70'
                            }`}
                        >
                            <Clock className="w-4 h-4" />
                            Health Timeline
                            {(timeline || []).length > 0 && (
                                <span className={`px-2 py-0.5 text-[10px] rounded-full font-black ${
                                    activeTab === 'timeline' ? 'bg-white/25 text-white' : 'bg-slate-200/80 text-slate-700'
                                }`}>
                                    {(timeline || []).length}
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab('diagnostic')}
                            className={`flex shrink-0 items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full font-black text-xs sm:text-sm transition-all duration-300 whitespace-nowrap ${
                                activeTab === 'diagnostic'
                                    ? 'bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-md shadow-teal-500/25'
                                    : 'text-slate-600 hover:text-teal-700 hover:bg-teal-50/70'
                            }`}
                        >
                            <Brain className="w-4 h-4" />
                            Diagnostic Pathway
                            {(diagnostics || []).length > 0 && (
                                <span className={`px-2 py-0.5 text-[10px] rounded-full font-black ${
                                    activeTab === 'diagnostic' ? 'bg-white/25 text-white' : 'bg-slate-200/80 text-slate-700'
                                }`}>
                                    {(diagnostics || []).length}
                                </span>
                            )}
                        </button>
                    </div>
                </div>

                {/* ── PROFILE TAB CONTENT ── */}
                {activeTab === 'profile' && (
                    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300">
                        {/* ── Check-In History (styled frosted container) ── */}
                        <div className="rounded-3xl bg-gradient-to-br from-white via-sky-50/35 to-teal-50/35 border border-sky-200/70 shadow-[0_12px_30px_-14px_rgba(14,116,144,0.18)] p-1">
                            <CheckinHistorySection patientId={patient.id} />
                        </div>

                        {/* ── Main Content Grid ── */}
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">

                    {/* ── Left Column ── */}
                    <div className="lg:col-span-4 space-y-4 sm:space-y-6">

                        {/* Staff-Recorded Vitals (Today / Latest) */}
                        {staffVitals && staffVitals.length > 0 && (() => {
                            const latest = staffVitals[0];
                            const recordedDate = latest.recordedAt ? new Date(latest.recordedAt) : null;
                            const formattedDate = recordedDate ? recordedDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
                            const formattedTime = recordedDate ? recordedDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : '';
                            const vitalItems = [
                                { label: 'BP', value: latest.bloodPressure, unit: 'mmHg', iconComponent: <Heart className="w-3.5 h-3.5 text-rose-500 inline mr-1" /> },
                                { label: 'Temp', value: latest.temperature, unit: '', iconComponent: <Thermometer className="w-3.5 h-3.5 text-amber-500 inline mr-1" /> },
                                { label: 'Pulse', value: latest.pulseRate, unit: 'bpm', iconComponent: <Activity className="w-3.5 h-3.5 text-emerald-500 inline mr-1" /> },
                                { label: 'SpO2', value: latest.spO2, unit: '', iconComponent: <Wind className="w-3.5 h-3.5 text-sky-500 inline mr-1" /> },
                                { label: 'Weight', value: latest.weight, unit: '', iconComponent: <Scale className="w-3.5 h-3.5 text-violet-500 inline mr-1" /> },
                                { label: 'Height', value: latest.height, unit: '', iconComponent: <Ruler className="w-3.5 h-3.5 text-indigo-500 inline mr-1" /> },
                            ].filter(v => v.value);
                            return (
                                <section className="bg-gradient-to-br from-teal-50 to-cyan-50 rounded-2xl shadow-sm border border-teal-200 p-4 sm:p-5 mb-0">
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="flex items-center gap-2">
                                            <div className="w-7 h-7 rounded-lg bg-teal-600 flex items-center justify-center">
                                                <Activity className="w-4 h-4 text-white" />
                                            </div>
                                            <div>
                                                <h2 className="text-sm font-black text-teal-900">In-Clinic Vitals (Staff-Recorded)</h2>
                                                <p className="text-[10px] text-teal-600 font-bold">
                                                    Recorded by <span className="text-teal-800">{latest.recordedBy || 'Nursing Staff'}</span>
                                                    {formattedDate && <> &bull; {formattedDate} at {formattedTime}</>}
                                                </p>
                                            </div>
                                        </div>
                                        {staffVitals.length > 1 && (
                                            <span className="text-[10px] font-bold text-teal-600 bg-teal-100 border border-teal-200 px-2 py-0.5 rounded-full">
                                                +{staffVitals.length - 1} more records
                                            </span>
                                        )}
                                    </div>
                                    {vitalItems.length > 0 ? (
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                            {vitalItems.map(v => (
                                                <div key={v.label} className="bg-white/80 rounded-xl px-3 py-2 border border-teal-100">
                                                    <p className="text-[9px] font-black text-teal-500 uppercase tracking-widest mb-0.5">{v.label}</p>
                                                    <p className="text-sm font-black text-slate-900 flex items-center">
                                                        {v.iconComponent} {v.value}
                                                        {v.unit && <span className="text-[10px] text-slate-400 font-medium ml-0.5">{v.unit}</span>}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-teal-600 font-medium">All vital values were empty.</p>
                                    )}
                                    {latest.notes && (
                                        <div className="mt-2 bg-white/70 rounded-lg px-3 py-2 border border-teal-100">
                                            <p className="text-[10px] font-bold text-teal-500 uppercase tracking-widest mb-0.5">Staff Notes</p>
                                            <p className="text-xs text-slate-700 font-medium">{latest.notes}</p>
                                        </div>
                                    )}
                                </section>
                            );
                        })()}

                        {/* Latest External Diagnostic Lab Panel */}
                        <section className="bg-gradient-to-br from-white via-teal-50/30 to-sky-50/40 rounded-3xl shadow-[0_12px_30px_-14px_rgba(15,23,42,0.15)] border border-teal-100/90 p-4 sm:p-6">
                            <div className="flex items-center justify-between mb-3 sm:mb-4">
                                <div>
                                    <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-500 to-sky-600 text-white flex items-center justify-center shadow-sm">
                                            <Activity className="w-4 h-4" />
                                        </span>
                                        Latest External Diagnostic Lab Panel
                                    </h2>
                                    <p className="text-[11px] text-slate-500 font-medium mt-1">
                                        Verified Diagnostic Laboratory Report Data
                                    </p>
                                </div>
                                <Link
                                    href={`/doctor/patient/${patient.id}/history`}
                                    className="text-xs font-black text-white bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 px-3.5 py-1.5 rounded-full shadow-sm transition-all"
                                >
                                    View History
                                </Link>
                            </div>
                            <div className="grid grid-cols-2 gap-2 sm:gap-3">
                                {[
                                    { label: 'HbA1c', value: getLatestVital('HbA1c'), unit: getVitalUnit('HbA1c') || '%', threshold: 6.0 },
                                    { label: 'Glucose', value: getLatestVital('Blood Glucose', 'Blood Sugar'), unit: getVitalUnit('Blood Glucose', 'Blood Sugar') || 'mg/dL', threshold: 100 },
                                    { label: 'Blood Pressure', value: getLatestVital('Blood Pressure').toString().replace(/mm\s*hg/i, '').trim(), unit: getVitalUnit('Blood Pressure') || 'mm Hg', threshold: null },
                                    { label: 'Cholesterol', value: getLatestVital('Total Cholesterol'), unit: getVitalUnit('Total Cholesterol') || 'mg/dL', threshold: 200 },
                                ].map(v => (
                                    <div key={v.label} className="p-3 sm:p-4 rounded-xl border border-slate-100 bg-slate-50 flex flex-col justify-center">
                                        <div className="text-[9px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 sm:mb-2">{v.label}</div>
                                        <div className="flex items-end gap-1 flex-wrap">
                                            <span className={`text-lg sm:text-2xl font-black leading-none ${v.threshold !== null && v.value !== '--' && parseFloat(v.value) > v.threshold ? 'text-red-500' : 'text-green-500'}`}>
                                                {v.value}
                                            </span>
                                            <span className="text-[9px] sm:text-[10px] text-slate-400 font-bold mb-0.5">{v.unit}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>

                    </div>

                    {/* ── Right Column ── */}
                    <div className="lg:col-span-8 space-y-4 sm:space-y-6">

                        {/* OnCoTrack Clinician Brief */}
                        {oncologyBrief.hasOncologyData && (
                            <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="px-4 py-3 sm:p-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                                    <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                                        <Activity className="w-4 h-4 sm:w-5 sm:h-5 text-teal-600" />
                                        OnCoTrack Clinician Brief
                                    </h2>
                                </div>
                                <div className="p-4 sm:p-6 space-y-5">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                        <div className="rounded-xl bg-teal-50 border border-teal-100 p-4">
                                            <p className="text-[10px] font-black text-teal-700 uppercase tracking-wider mb-1">Diagnosis date</p>
                                            <p className="text-sm font-black text-slate-900">{oncologyBrief.diagnosisDate}</p>
                                        </div>
                                        <div className="rounded-xl bg-blue-50 border border-blue-100 p-4">
                                            <p className="text-[10px] font-black text-blue-700 uppercase tracking-wider mb-1">Treatment intent</p>
                                            <p className="text-sm font-black text-slate-900">{oncologyBrief.treatmentIntent}</p>
                                        </div>
                                        <div className="rounded-xl bg-amber-50 border border-amber-100 p-4">
                                            <p className="text-[10px] font-black text-amber-700 uppercase tracking-wider mb-1">Next milestone</p>
                                            <p className="text-sm font-black text-slate-900">{oncologyBrief.nextMilestone}</p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                                        <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                                            <p className="text-xs font-black text-slate-500 uppercase tracking-wider mb-2">Clinician summary</p>
                                            <p className="text-sm text-slate-700 leading-relaxed font-medium">{oncologyBrief.clinicianSummary}</p>
                                            <p className="text-xs text-slate-500 font-semibold mt-3">
                                                Owner: <span className="text-slate-900 font-black">{oncologyBrief.owner}</span>
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-slate-100 bg-white p-4">
                                            <p className="text-xs font-black text-slate-500 uppercase tracking-wider mb-3">Latest oncology markers</p>
                                            {oncologyBrief.markers.length > 0 ? (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                    {(() => {
                                                        const PRIMARY_TUMOR_MARKERS = ['cea', 'ca 15-3', 'ca-15-3', 'psa', 'free psa', 'ca-125', 'ca 125', 'ca 19-9', 'afp', 'he4'];
                                                        const sorted = [...oncologyBrief.markers].sort((a, b) => {
                                                            const aIsTumor = PRIMARY_TUMOR_MARKERS.some(t => a.name.toLowerCase().includes(t));
                                                            const bIsTumor = PRIMARY_TUMOR_MARKERS.some(t => b.name.toLowerCase().includes(t));
                                                            if (aIsTumor && !bIsTumor) return -1;
                                                            if (!aIsTumor && bIsTumor) return 1;
                                                            return 0;
                                                        });

                                                        return sorted.map(marker => {
                                                            const isAbnormal = marker.status && (
                                                                marker.status.toLowerCase().includes('low') ||
                                                                marker.status.toLowerCase().includes('high') ||
                                                                marker.status.toLowerCase().includes('critical') ||
                                                                marker.status.toLowerCase().includes('elevated')
                                                            );

                                                            return (
                                                                <div
                                                                    key={`${marker.name}-${marker.date}`}
                                                                    className={`rounded-xl p-3 transition-all ${
                                                                        isAbnormal
                                                                            ? 'bg-red-50/95 border-2 border-red-300 text-red-900 shadow-md ring-1 ring-red-200'
                                                                            : 'bg-slate-50 border border-slate-200/80 hover:border-teal-200'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-start justify-between gap-2">
                                                                        <p className={`text-xs font-black leading-tight ${isAbnormal ? 'text-red-950 font-extrabold' : 'text-slate-800'}`}>
                                                                            {marker.name}
                                                                        </p>
                                                                        {marker.status && (
                                                                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md shrink-0 flex items-center gap-1 shadow-2xs ${
                                                                                isAbnormal
                                                                                    ? 'bg-red-600 text-white font-bold'
                                                                                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                                            }`}>
                                                                                {isAbnormal && <AlertTriangle className="w-2.5 h-2.5 text-white animate-pulse" />}
                                                                                {marker.status}
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    <div className="flex items-end justify-between mt-1.5">
                                                                        <div>
                                                                            <p className={`text-sm font-black ${isAbnormal ? 'text-red-800' : 'text-slate-900'}`}>
                                                                                {marker.value} <span className={`text-[10px] font-bold ${isAbnormal ? 'text-red-600' : 'text-slate-400'}`}>{marker.unit}</span>
                                                                            </p>
                                                                        </div>

                                                                    </div>
                                                                </div>
                                                            );
                                                        });
                                                    })()}
                                                </div>
                                            ) : (
                                                <p className="text-sm text-slate-500 font-medium">No marker trend available.</p>
                                            )}
                                        </div>
                                    </div>

                                    {oncologyBrief.evidence.length > 0 && (
                                        <div>
                                            <p className="text-xs font-black text-slate-500 uppercase tracking-wider mb-3">Evidence reviewed</p>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                                {oncologyBrief.evidence.map(item => (
                                                    <div key={item} className="flex items-start gap-2 rounded-lg bg-white border border-slate-100 px-3 py-2">
                                                        <CheckCircle2 className="w-4 h-4 text-teal-600 mt-0.5 flex-shrink-0" />
                                                        <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">{item}</p>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        {oncologyBrief.lanes.map(lane => (
                                            <div key={lane.label} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">{lane.label}</p>
                                                <p className="text-xs font-bold text-slate-800 mt-1">{lane.status}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </section>
                        )}

                        {/* Combined: Vertical Side Tags (left) + 3D Rotatable Medications (right) — no outer white box */}
                        <section className="py-2 overflow-visible">
                            <div className="flex flex-col md:flex-row items-start gap-5 sm:gap-6">
                                <div className="w-full md:w-44 shrink-0">
                                    <SideFileTags
                                        allergies={allergies && allergies.length > 0 ? allergies.map((a: any) => a.allergen) : patient.allergies}
                                        pastSurgeries={patient.pastSurgeries}
                                        lifestyle={patient.lifestyle}
                                    />
                                </div>
                                <div className="flex-1 w-full min-w-0">
                                    <MedicationsOrbital3D
                                        medications={displayMedications}
                                        patientId={patient.id}
                                        isLoadingId={isLoading}
                                        onAction={(med, action) => handleMedAction(action, med)}
                                        onEdit={(med) => setEditingMed(med)}
                                    />
                                </div>
                            </div>
                        </section>
                    </div>
                </div>

            {/* ══ Side-by-side: Lab Reports (3D Drawer) + Consultation History (3D Semi-Ring) ══ */}
            <div className="mt-6 sm:mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {/* Lab Reports */}
                <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-visible">
                    <div className="px-4 py-3 sm:p-5 border-b border-slate-100 flex items-center justify-between">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                            <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-red-500" />
                            Lab Reports
                        </h2>
                        <span className="text-xs font-bold text-slate-400 bg-slate-50 px-2 py-1 rounded-md">{reports.length} Files</span>
                    </div>

                    {reports.length > 0 ? (
                        <DoctorReportDrawer3D
                            reports={reports}
                            onDeleteReport={handleDeleteReport}
                        />
                    ) : (
                        <div className="text-center py-8 sm:py-12">
                            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3">
                                <FileText className="w-5 h-5 sm:w-6 sm:h-6 text-slate-300" />
                            </div>
                            <p className="text-slate-400 font-medium text-xs sm:text-sm">No reports uploaded yet</p>
                        </div>
                    )}
                </section>

                {/* Consultation History (clean heading + 3D orbital ring, no heavy card box) */}
                <div>
                    <div className="flex items-center justify-between mb-3 px-1">
                        <div className="flex items-center gap-2.5">
                            <Stethoscope className="w-5 h-5 text-teal-600" />
                            <div>
                                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">Consultation History</h2>
                                <p className="text-[11px] font-semibold text-slate-500">Full visit records — visible to all doctors</p>
                            </div>
                        </div>
                        <span className="bg-teal-50 border border-teal-200 text-teal-700 text-xs font-black px-3 py-1 rounded-full">
                            {(consultationHistory || []).length} {(consultationHistory || []).length === 1 ? 'Visit' : 'Visits'}
                        </span>
                    </div>

                    {(consultationHistory || []).length > 0 ? (
                        <div className="rounded-3xl overflow-visible">
                            <ConsultationOrbitalRing3D consultations={consultationHistory as any[]} />
                        </div>
                    ) : (
                        <div className="text-center py-12">
                            <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
                                <Stethoscope className="w-7 h-7 text-slate-300" />
                            </div>
                            <p className="text-slate-500 font-black text-base">No Consultation History</p>
                            <p className="text-slate-400 text-sm font-medium mt-1">Records will appear here after completing a consultation</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Pinned Flippable Sticky Notes for Private Clinical Notes */}
            <FloatingStickyNotes notes={privateNotes || []} />
        </div>
    )}

                {/* ── TIMELINE TAB CONTENT ── */}
                {activeTab === 'timeline' && (
                    <div className="space-y-6 animate-in fade-in duration-300">
                        {/* Search & Filter Header */}
                        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
                            <div className="relative flex-1 w-full">
                                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                                <input
                                    type="text"
                                    placeholder="Search patient timeline events, lab reports, medications..."
                                    value={timelineSearch}
                                    onChange={(e) => setTimelineSearch(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 bg-slate-50 text-sm font-medium"
                                />
                            </div>
                            <div className="flex flex-nowrap gap-2 overflow-x-auto w-full md:w-auto">
                                {['All', 'Appointment', 'Test', 'Medication'].map((type) => (
                                    <button
                                        key={type}
                                        onClick={() => setTimelineFilter(type)}
                                        className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                                            timelineFilter === type
                                                ? 'bg-teal-600 text-white shadow-sm'
                                                : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                                        }`}
                                    >
                                        {type}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Timeline Events List */}
                        {(() => {
                            const filteredEvents = (timeline || []).filter((e: any) => {
                                const matchesType = timelineFilter === 'All' || (e.eventType || '').toLowerCase() === timelineFilter.toLowerCase();
                                const matchesSearch = (e.title || '').toLowerCase().includes(timelineSearch.toLowerCase()) ||
                                    (e.description || '').toLowerCase().includes(timelineSearch.toLowerCase());
                                return matchesType && matchesSearch;
                            });

                            const now = new Date();
                            const upcomingEvents = filteredEvents
                                .filter((e: any) => new Date(e.eventDate) > now)
                                .sort((a: any, b: any) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());
                            const pastEvents = filteredEvents
                                .filter((e: any) => new Date(e.eventDate) <= now)
                                .sort((a: any, b: any) => new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime());

                            return (
                                <div className="space-y-6">
                                    {/* Upcoming Events */}
                                    {upcomingEvents.length > 0 && (
                                        <div className="bg-gradient-to-br from-teal-50/80 to-slate-50 rounded-2xl p-5 border border-teal-200 shadow-sm">
                                            <h3 className="font-black text-sm text-slate-900 mb-3 flex items-center gap-2">
                                                <Calendar className="w-4 h-4 text-teal-600" />
                                                Upcoming Scheduled Events ({upcomingEvents.length})
                                            </h3>
                                            <div className="space-y-3">
                                                {upcomingEvents.map((event: any) => (
                                                    <div key={event.id} className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-start gap-3">
                                                        <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center flex-shrink-0 text-teal-600 font-bold border border-teal-100">
                                                            <div className="text-center leading-none">
                                                                <span className="block text-[9px] uppercase text-teal-500 font-bold">{new Date(event.eventDate).toLocaleString('default', { month: 'short' })}</span>
                                                                <span className="text-sm font-black">{new Date(event.eventDate).getDate()}</span>
                                                            </div>
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <h4 className="font-bold text-sm text-slate-900 break-words">{event.title}</h4>
                                                            <p className="text-xs text-slate-500 mt-0.5 whitespace-pre-wrap break-words">{event.description || "No specific details"}</p>
                                                            <div className="mt-1.5 flex items-center gap-2">
                                                                <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-md border ${
                                                                    event.status === 'completed' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' :
                                                                    event.status === 'cancelled' ? 'bg-red-50 text-red-600 border-red-100' :
                                                                    'bg-amber-50 text-amber-600 border-amber-100'
                                                                }`}>
                                                                    {event.status || 'Pending'}
                                                                </span>
                                                                <span className="text-[10px] text-slate-400 font-medium capitalize">• {event.eventType}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Timeline Feed */}
                                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                                        <div className="flex items-center justify-between mb-6">
                                            <h3 className="font-black text-base text-slate-900 flex items-center gap-2">
                                                <Clock className="w-5 h-5 text-teal-600" />
                                                Chronological Patient Health Journey
                                            </h3>
                                            <span className="text-xs font-bold text-slate-400">
                                                {pastEvents.length} events logged
                                            </span>
                                        </div>

                                        {pastEvents.length === 0 ? (
                                            <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                                <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                                                <p className="text-sm font-bold text-slate-600">No events logged yet for this patient</p>
                                            </div>
                                        ) : (
                                            <div className="relative space-y-6">
                                                {/* Continuous Dashed Vertical Line - Centered at 20px */}
                                                <div className="absolute left-5 top-3.5 bottom-3.5 w-0.5 -translate-x-1/2 border-l-2 border-dashed border-teal-300" />
                                                {pastEvents.map((event: any) => {
                                                    const isReport = event.isReport || event.reportId;
                                                    return (
                                                        <div key={event.id} className="relative pl-11 sm:pl-12">
                                                            {/* Green Circle Node - Centered at 20px */}
                                                            <div className="absolute left-5 top-3.5 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-white ring-2 ring-teal-400 bg-teal-500 z-10 shadow-sm" />
                                                            <div className="bg-slate-50/80 hover:bg-white p-4 rounded-xl border border-slate-200 shadow-sm transition-all hover:shadow-md">
                                                                <div className="flex items-start justify-between gap-3">
                                                                    <div className="min-w-0">
                                                                        <h4 className="font-black text-sm sm:text-base text-slate-900 break-words">{event.title}</h4>
                                                                        <p className="text-[11px] text-slate-400 font-bold mt-0.5 flex flex-wrap items-center gap-2 break-words">
                                                                            <span>{new Date(event.eventDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                                                            <span>•</span>
                                                                            <span className="uppercase text-teal-600 font-black">{event.eventType}</span>
                                                                        </p>
                                                                    </div>
                                                                    <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-md border ${
                                                                        event.status === 'completed' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' :
                                                                        'bg-amber-50 text-amber-600 border-amber-100'
                                                                    }`}>
                                                                        {event.status || 'Completed'}
                                                                    </span>
                                                                </div>

                                                                {event.description && (
                                                                    <p className="text-xs sm:text-sm text-slate-600 font-medium mt-2 leading-relaxed whitespace-pre-wrap break-words">
                                                                        {event.description}
                                                                    </p>
                                                                )}

                                                                {isReport && event.reportId && (
                                                                    <Link
                                                                        href={`/labreports/${event.reportId}`}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-700 font-bold text-xs rounded-lg border border-teal-200 transition-colors"
                                                                    >
                                                                        <FileText className="w-3.5 h-3.5" />
                                                                        View Linked Lab Report
                                                                        <ArrowRight className="w-3 h-3" />
                                                                    </Link>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                )}

                {/* ── DIAGNOSTIC TAB CONTENT ── */}
                {activeTab === 'diagnostic' && (
                    <div className="space-y-6 animate-in fade-in duration-300">
                        {(() => {
                            const STATUS_CFG: Record<string, { label: string; color: string; bg: string; border: string; dot: string; Icon: any }> = {
                                source_transcribed: { label: 'Source image transcription', color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200', dot: 'bg-blue-500', Icon: FileText },
                                improving: { label: 'Improving', color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200', dot: 'bg-emerald-500', Icon: TrendingDown },
                                stable: { label: 'Stable', color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', dot: 'bg-amber-500', Icon: Minus },
                                worsening: { label: 'Worsening', color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', dot: 'bg-red-500', Icon: TrendingUp },
                            };

                            if (!diagnostics || diagnostics.length === 0) {
                                return (
                                    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
                                        <div className="w-16 h-16 rounded-2xl bg-violet-50 border border-violet-100 flex items-center justify-center mx-auto mb-4 text-violet-500">
                                            <Brain className="w-8 h-8" />
                                        </div>
                                        <h3 className="text-lg font-black text-slate-900">No Diagnostic Pathway Created Yet</h3>
                                        <p className="text-sm text-slate-500 max-w-md mx-auto mt-1 font-medium leading-relaxed">
                                            You haven&apos;t documented a diagnostic pathway for <span className="font-bold text-slate-700">{patient.name}</span> yet. Create one during consultation to track signals, evidence, staging, and treatment pathways.
                                        </p>
                                        <Link
                                            href={`/doctor/consultation/${patient.id}`}
                                            className="inline-flex items-center gap-2 mt-5 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-md transition-all"
                                        >
                                            <Stethoscope className="w-4 h-4" />
                                            Start Consultation & Create Pathway
                                        </Link>
                                    </div>
                                );
                            }

                            const currentStatus = STATUS_CFG[activeDiagnostic?.conditionStatus as string] || STATUS_CFG.stable;

                            const mapNodes: DiagnosticNode[] = (activeDiagnostic?.nodes || []).map((n: any, i: number) => ({
                                id: n.id || `n${i}`,
                                title: n.title || 'Node',
                                description: n.description || '',
                                type: n.type || 'diagnosis',
                                date: n.date ? new Date(n.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '',
                                x: i,
                                y: 0,
                                connections: n.connections || [],
                                parameters: (n.parameters || []).map((p: any) => ({
                                    id: `${n.id}-${p.name}`,
                                    name: p.name,
                                    value: p.value,
                                    unit: p.unit,
                                    status: p.status ?? (activeDiagnostic?.conditionStatus === 'source_transcribed' ? 'review' : 'normal'),
                                    timestamp: n.date || '',
                                })),
                            }));

                            return (
                                <div className="space-y-6">
                                    {/* Condition Tabs Selector */}
                                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-4 flex-wrap">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-black uppercase text-slate-400 tracking-wider">Condition Pathways:</span>
                                            {diagnostics.map((d: any) => {
                                                const cfg = STATUS_CFG[d.conditionStatus as string] || STATUS_CFG.stable;
                                                const isSelected = activeDiagnostic?.id === d.id;
                                                return (
                                                    <button
                                                        key={d.id}
                                                        onClick={() => setSelectedDiagId(d.id)}
                                                        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border ${
                                                            isSelected
                                                                ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                                                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-300'
                                                        }`}
                                                    >
                                                        <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : cfg.dot}`} />
                                                        {d.conditionName}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        <Link
                                            href={`/doctor/consultation/${patient.id}`}
                                            className="text-xs font-bold text-teal-600 hover:text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
                                        >
                                            <Edit2 className="w-3.5 h-3.5" />
                                            Update Pathway
                                        </Link>
                                    </div>

                                    {/* Active Pathway Map & Details */}
                                    {activeDiagnostic && (
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                            {/* Map Visualizer (2/3) */}
                                            <div className="lg:col-span-8 space-y-4">
                                                <div className={`p-4 ${currentStatus.bg} rounded-2xl border ${currentStatus.border} flex items-center justify-between`}>
                                                    <div className="flex items-center gap-2">
                                                        <currentStatus.Icon className={`w-4 h-4 ${currentStatus.color}`} />
                                                        <span className={`text-xs font-black ${currentStatus.color}`}>
                                                            <span className="font-black underline">{activeDiagnostic.conditionName}</span> — {activeDiagnostic.conditionStatus === 'source_transcribed' ? 'Record status' : 'Clinical Assessment'}: {currentStatus.label}
                                                        </span>
                                                    </div>
                                                    {activeDiagnostic.updatedAt && (
                                                        <span className="text-[10px] text-slate-500 font-bold">
                                                            Updated {new Date(activeDiagnostic.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                        </span>
                                                    )}
                                                </div>

                                                <DiagnosticMap nodes={mapNodes} />
                                            </div>

                                            {/* Clinical Pathway Summary Cards (1/3) */}
                                            <div className="lg:col-span-4 relative min-h-0">
                                                <div className="lg:absolute lg:inset-0 flex flex-col gap-4">
                                                    {/* Treatment Plan */}
                                                    {activeDiagnostic.treatmentPlan && (
                                                    <div className="bg-white max-h-[320px] lg:max-h-none flex-1 min-h-0 rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                                                        <div className="p-5 pb-3 flex items-center gap-3 shrink-0">
                                                            <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                                                                <Pill className="w-4 h-4 text-teal-600" />
                                                                {activeDiagnostic.conditionStatus === 'source_transcribed' ? 'Record Note' : 'Treatment Plan'}
                                                            </h4>
                                                        </div>
                                                        <div className="diagnostic-panel-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                                                            <p className="text-xs text-slate-600 font-medium leading-relaxed whitespace-pre-wrap">
                                                                {activeDiagnostic.treatmentPlan}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    )}

                                                    {/* Clinical Notes */}
                                                    {activeDiagnostic.clinicalNotes && (
                                                    <div className="bg-white max-h-[320px] lg:max-h-none flex-1 min-h-0 rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                                                        <div className="p-5 pb-3 flex items-center gap-3 shrink-0">
                                                            <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                                                                <FileText className="w-4 h-4 text-rose-500" />
                                                                {activeDiagnostic.conditionStatus === 'source_transcribed' ? 'Source Notes' : 'Diagnostic Clinical Notes'}
                                                            </h4>
                                                        </div>
                                                        <div className="diagnostic-panel-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                                                            <p className="text-xs text-slate-600 font-medium leading-relaxed whitespace-pre-wrap">
                                                                {activeDiagnostic.clinicalNotes}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </div>
                )}



            {/* ── Delete Confirmation Modal ── */}
            <AnimatePresence>
                {confirmDeleteReport && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
                        onClick={() => setConfirmDeleteReport(null)}
                    >
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0, y: 20 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.9, opacity: 0, y: 20 }}
                            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                            className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden mx-4"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex flex-col items-center pt-7 pb-4 px-5 text-center">
                                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-red-50 border-2 border-red-100 flex items-center justify-center mb-4">
                                    <Trash2 className="w-7 h-7 sm:w-8 sm:h-8 text-red-500" />
                                </div>
                                <h3 className="text-base sm:text-lg font-black text-slate-900 mb-1">Delete Lab Report?</h3>
                                <p className="text-xs sm:text-sm text-slate-500 font-medium leading-relaxed">
                                    You are about to permanently delete
                                </p>
                                <div className="mt-2 px-3 py-1.5 bg-red-50 border border-red-100 rounded-lg flex items-center gap-2 w-full">
                                    <FileText className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                                    <span className="text-xs sm:text-sm font-bold text-red-700 truncate">
                                        {confirmDeleteReport.fileName}
                                    </span>
                                </div>
                                <p className="text-[10px] sm:text-xs text-slate-400 font-medium mt-3">
                                    This action cannot be undone.
                                </p>
                            </div>
                            <div className="flex items-center gap-3 px-5 pb-5 sm:px-6 sm:pb-6">
                                <button
                                    onClick={() => setConfirmDeleteReport(null)}
                                    className="flex-1 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={confirmAndDelete}
                                    className="flex-1 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-red-500 hover:bg-red-600 rounded-xl transition-colors shadow-sm shadow-red-200 flex items-center justify-center gap-2"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Delete
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Edit Medication Modal (Bottom-sheet on mobile, centred on desktop) ── */}
            <AnimatePresence>
                {editingMed && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-sm"
                        onClick={() => setEditingMed(null)}
                    >
                        <motion.div
                            initial={{ y: 60, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: 60, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
                            className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full sm:max-w-md overflow-hidden flex flex-col max-h-[90vh]"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Drag handle — mobile only */}
                            <div className="flex justify-center pt-3 pb-1 sm:hidden">
                                <div className="w-10 h-1 bg-slate-200 rounded-full" />
                            </div>

                            {/* Header */}
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                                <h3 className="text-base sm:text-lg font-bold text-slate-800 flex items-center gap-2">
                                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                                        <Edit2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                    </div>
                                    Edit Medication
                                </h3>
                                <button
                                    onClick={() => setEditingMed(null)}
                                    className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors"
                                >
                                    <X className="w-4 h-4 sm:w-5 sm:h-5" />
                                </button>
                            </div>

                            {/* Body */}
                            <div className="p-4 sm:p-5 space-y-3 sm:space-y-4 flex-1 overflow-y-auto">
                                <div>
                                    <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5">Medicine Name *</label>
                                    <input
                                        type="text"
                                        value={editForm.name}
                                        onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all"
                                        placeholder="e.g. Dolo 650"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5">Dosage</label>
                                        <input
                                            type="text"
                                            value={editForm.dosage}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, dosage: e.target.value }))}
                                            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all"
                                            placeholder="e.g. 500mg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5">Frequency</label>
                                        <div className="relative">
                                            <div
                                                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-900 rounded-lg text-sm font-medium cursor-pointer flex justify-between items-center transition-all hover:border-teal-500"
                                                onClick={() => setIsFreqDropdownOpen(!isFreqDropdownOpen)}
                                            >
                                                <span className={editForm.frequency ? "text-slate-900" : "text-slate-400"}>
                                                    {editForm.frequency || "Select frequency..."}
                                                </span>
                                                <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${isFreqDropdownOpen ? 'rotate-180' : ''}`} />
                                            </div>

                                            {isFreqDropdownOpen && (
                                                <div className="absolute top-[100%] mt-1 left-0 right-0 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden z-50">
                                                    <div className="max-h-48 overflow-y-auto p-1 scrollbar-thin scrollbar-thumb-slate-200">
                                                        {FREQUENCIES.map(f => (
                                                            <button
                                                                key={f.label}
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setEditForm(prev => ({ ...prev, frequency: f.label }));
                                                                    setIsFreqDropdownOpen(false);
                                                                }}
                                                                className={`w-full text-left px-3 py-2 text-sm font-medium transition-colors rounded-lg mb-0.5 ${editForm.frequency === f.label ? 'bg-teal-50 text-teal-700 font-bold' : 'hover:bg-slate-50 text-slate-700'}`}
                                                            >
                                                                {f.label}
                                                            </button>
                                                        ))}
                                                        {editForm.frequency && !FREQUENCIES.some(f => f.label === editForm.frequency) && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setIsFreqDropdownOpen(false);
                                                                }}
                                                                className="w-full text-left px-3 py-2 text-sm font-bold transition-colors rounded-lg bg-teal-50 text-teal-700"
                                                            >
                                                                {editForm.frequency} (Custom)
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5">Purpose</label>
                                    <input
                                        type="text"
                                        value={editForm.purpose}
                                        onChange={(e) => setEditForm(prev => ({ ...prev, purpose: e.target.value }))}
                                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all"
                                        placeholder="e.g. For fever"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">Duration (days)</label>
                                    <p className="text-[10px] text-slate-400 font-medium mb-1.5">Leave blank for ongoing / indefinite medication</p>
                                    <input
                                        type="number"
                                        min="1"
                                        max="365"
                                        value={editForm.durationDays}
                                        onChange={(e) => setEditForm(prev => ({ ...prev, durationDays: e.target.value }))}
                                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all"
                                        placeholder="e.g. 10  (auto-stops after 10 days)"
                                    />
                                    {(() => {
                                        const freq = FREQUENCIES.find(f => f.label === editForm.frequency);
                                        const days = parseInt(editForm.durationDays);
                                        if (freq && freq.multiplier > 0 && days > 0) {
                                            const total = Math.ceil(freq.multiplier * days);
                                            return (
                                                <p className="mt-2 text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5">
                                                    💊 Total needed: {total} tablets/doses
                                                </p>
                                            )
                                        }
                                        return null;
                                    })()}
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="px-4 py-4 sm:px-5 sm:py-5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3">
                                <button
                                    onClick={() => setEditingMed(null)}
                                    className="px-4 py-2 text-xs sm:text-sm font-bold text-slate-600 hover:text-slate-800 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSaveEdit}
                                    disabled={!editForm.name.trim() || isLoading?.endsWith('-save')}
                                    className="px-4 sm:px-5 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-300 text-white text-xs sm:text-sm font-bold rounded-lg shadow-sm transition-all flex items-center gap-2"
                                >
                                    {isLoading?.endsWith('-save') ? (
                                        <>
                                            <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin flex-shrink-0" />
                                            Saving...
                                        </>
                                    ) : 'Save Changes'}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

        </div>
    </div>
);
}
