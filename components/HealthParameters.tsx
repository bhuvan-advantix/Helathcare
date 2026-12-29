"use client";

import { useState, useMemo } from 'react';
import { sanitizeHtml } from '@/lib/security/sanitize';
import {
    BarChart,
    Bar,
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';
import {
    Activity,
    Droplets,
    Scale,
    Heart,
    Calendar,
    FlaskConical,
    Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { generateHealthParametersAnalysis } from '@/app/actions/healthParameters';
import { useRouter } from 'next/navigation';

// Parameters to EXCLUDE from all views (not clinically tracked)
const EXCLUDED_PARAMS = ['weight', 'height'];
const CHART_COLORS = ['#ec4899', '#10b981', '#f43f5e', '#8b5cf6', '#0ea5e9', '#f59e0b', '#14b8a6', '#a855f7'];

const isExcluded = (paramName: string) =>
    EXCLUDED_PARAMS.some(ex => paramName.toLowerCase().includes(ex));

const getMetricKey = (parameterName: string) =>
    `metric_${parameterName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_')}`;

const parseNumericValue = (value: unknown) => {
    const match = String(value ?? '').match(/-?\d+(?:\.\d+)?/);
    if (!match) return null;
    const numericValue = Number(match[0]);
    return Number.isFinite(numericValue) ? numericValue : null;
};

export default function HealthParameters({ history, analyses }: { history: any[], analyses: Record<string, string> }) {
    const [analyzingIds, setAnalyzingIds] = useState<Record<string, boolean>>({});
    const [localAnalyses, setLocalAnalyses] = useState<Record<string, string>>({});
    const [visibleAnalyses, setVisibleAnalyses] = useState<Record<string, boolean>>({});
    const [selectedMetricKey, setSelectedMetricKey] = useState('');
    const router = useRouter();

    // Filter out Weight and Height globally
    const filteredHistory = useMemo(() =>
        history.filter(r => !isExcluded(r.parameterName || '')),
        [history]);

    // Group history by CALENDAR DATE (YYYY-MM-DD) so same-day tests appear in one card
    const groupedHistory = useMemo(() => {
        const groups: Record<string, any[]> = {};
        filteredHistory.forEach(record => {
            // Normalise to YYYY-MM-DD, while keeping undated report values visible.
            const rawDate = (record.testDate || '').toString().slice(0, 10);
            const calendarDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && !isNaN(new Date(rawDate).getTime())
                ? rawDate
                : 'undated';
            if (!groups[calendarDate]) groups[calendarDate] = [];
            groups[calendarDate].push(record);
        });

        return Object.entries(groups)
            .map(([date, records]) => {
                const dateObj = date === 'undated' ? null : new Date(date);
                const day = dateObj?.getDate();
                const month = dateObj?.toLocaleDateString('en-US', { month: 'short' });
                const year = dateObj?.getFullYear().toString().slice(-2);

                return {
                    date,
                    fullDate: dateObj
                        ? dateObj.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
                        : 'Date not recorded',
                    shortDate: dateObj ? `${day} ${month} '${year}` : 'Date not recorded',
                    records,
                    labReportId: records[0]?.labReportId
                };
            })
            .sort((a, b) => {
                if (a.date === 'undated') return 1;
                if (b.date === 'undated') return -1;
                return new Date(b.date).getTime() - new Date(a.date).getTime();
            });
    }, [filteredHistory]);

    // Build chart series from the parameters present in the patient's records.
    const chartSeries = useMemo(() => {
        const series = new Map<string, { key: string; name: string; unit: string; color: string }>();

        filteredHistory.forEach(record => {
            const name = String(record.parameterName || '').trim();
            if (!name || parseNumericValue(record.value) === null) return;

            const key = getMetricKey(name);
            if (!series.has(key)) {
                series.set(key, {
                    key,
                    name,
                    unit: record.unit || '',
                    color: CHART_COLORS[series.size % CHART_COLORS.length],
                });
            }
        });

        return Array.from(series.values());
    }, [filteredHistory]);

    // Prepare chart data from the same report-backed history.
    const chartData = useMemo(() => {
        return [...groupedHistory].reverse().map(group => {
            const dataPoint: any = { date: group.date === 'undated' ? 'Unknown date' : group.shortDate };
            group.records.forEach(r => {
                const value = parseNumericValue(r.value);
                if (value !== null) dataPoint[getMetricKey(r.parameterName)] = value;
            });
            return dataPoint;
        });
    }, [groupedHistory]);

    const activeMetric = useMemo(() => {
        return chartSeries.find(series => series.key === selectedMetricKey) || chartSeries[0];
    }, [chartSeries, selectedMetricKey]);

    const activeChartData = useMemo(() => {
        if (!activeMetric) return [];
        return chartData.filter(point => typeof point[activeMetric.key] === 'number');
    }, [activeMetric, chartData]);

    const handleGenerateAnalysis = async (date: string, parameters: any[], patientId: string) => {
        if (!date || !parameters || parameters.length === 0) {
            console.warn("No parameters provided for analysis");
            return;
        }

        console.log("Starting analysis for date:", date);
        setAnalyzingIds(prev => ({ ...prev, [date]: true }));

        try {
            const result = await generateHealthParametersAnalysis(
                parameters,
                date,
                patientId
            );
            console.log("Analysis result:", result);

            if (result.success && result.analysis) {
                setLocalAnalyses(prev => ({ ...prev, [date]: result.analysis }));
                setVisibleAnalyses(prev => ({ ...prev, [date]: true }));
                router.refresh();
            } else {
                console.error("Analysis generation failed:", result.error || "Unknown error");
                // Set error message in local analyses
                setLocalAnalyses(prev => ({
                    ...prev,
                    [date]: `<div class="p-4 bg-red-50 text-red-600 rounded-xl">Unable to generate analysis. ${result.error || 'Please try again later.'}</div>`
                }));
            }
        } catch (error) {
            console.error("Analysis failed with exception:", error);
            setLocalAnalyses(prev => ({
                ...prev,
                [date]: `<div class="p-4 bg-red-50 text-red-600 rounded-xl">Failed to generate analysis. Please check your connection and try again.</div>`
            }));
        } finally {
            setAnalyzingIds(prev => ({ ...prev, [date]: false }));
        }
    };

    const getParamIcon = (param: string) => {
        if (param.includes('Glucose')) return <Droplets className="w-4 h-4 text-pink-500" />;
        if (param.includes('Pressure')) return <Activity className="w-4 h-4 text-emerald-500" />;
        if (param.includes('HbA1c')) return <Scale className="w-4 h-4 text-violet-500" />;
        if (param.includes('Cholesterol')) return <Heart className="w-4 h-4 text-rose-500" />;
        return <Activity className="w-4 h-4 text-slate-500" />;
    };

    const cleanValue = (val: string | null) => {
        if (!val) return null;
        let cleaned = val.replace(/^[HLNhln]\s+/, '').replace(/^(High|Low|Normal)\s+/i, '').trim();
        cleaned = cleaned.replace(/\s*mm\s*Hg$/i, '').replace(/\s*mg\/dL$/i, '').replace(/\s*%$/, '').trim();
        return cleaned;
    };

    // --- Empty State Check ---
    if (!filteredHistory || filteredHistory.length === 0) {
        return (
            <div className="max-w-5xl mx-auto px-4 py-12 sm:py-20 flex flex-col items-center justify-center text-center space-y-6">
                <div className="relative">
                    <div className="w-20 h-20 bg-teal-50 rounded-full flex items-center justify-center animate-pulse">
                        <Activity className="w-10 h-10 text-teal-500" />
                    </div>
                    <div className="absolute -top-1 -right-1 w-6 h-6 bg-white rounded-full flex items-center justify-center shadow-sm">
                        <div className="w-2 h-2 bg-teal-500 rounded-full animate-ping" />
                    </div>
                </div>

                <div className="space-y-2 max-w-lg">
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
                        No Health Parameters Yet
                    </h2>
                    <p className="text-sm sm:text-base text-slate-500 leading-relaxed">
                        We haven't found any health metrics to track. Upload your first lab report to automatically extract and visualize key parameters like <span className="font-semibold text-teal-600">Blood Glucose</span>, <span className="font-semibold text-teal-600">Cholesterol</span>, and <span className="font-semibold text-teal-600">Blood Pressure</span>.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
            {/* Page Heading */}
            <div className="px-1">
                <h1 className="text-3xl sm:text-4xl font-black text-slate-900">
                    Health <span className="text-teal-600">Parameters</span>
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">Track and analyze your health metrics over time</p>
            </div>

            {/* Single-metric trend chart: each parameter keeps its own unit and scale. */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-100 shadow-sm"
            >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4 sm:mb-6">
                    <div>
                        <h3 className="text-base sm:text-lg md:text-xl font-bold text-slate-900">Health Trends Overview</h3>
                        <p className="text-xs text-slate-500 mt-1">View one parameter at a time for a clearer trend.</p>
                    </div>
                    {chartSeries.length > 0 && (
                        <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600">
                            <span className="sr-only">Select health parameter</span>
                            <select
                                value={activeMetric?.key || ''}
                                onChange={(event) => setSelectedMetricKey(event.target.value)}
                                className="w-full sm:w-auto min-w-[190px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                            >
                                {chartSeries.map(series => (
                                    <option key={series.key} value={series.key}>
                                        {series.name}{series.unit ? ` (${series.unit})` : ''}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                </div>

                {activeMetric && (
                    <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: activeMetric.color }} />
                        {activeMetric.name}{activeMetric.unit ? ` (${activeMetric.unit})` : ''}
                    </div>
                )}

                <div className="h-[280px] sm:h-[350px] md:h-[400px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                            data={activeChartData}
                            margin={{ top: 10, right: 15, left: 0, bottom: 10 }}
                        >
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis
                                dataKey="date"
                                tick={{ fill: '#64748b', fontSize: 9, fontWeight: 600 }}
                                height={45}
                                interval="preserveStartEnd"
                            />
                            <YAxis
                                tick={{ fill: '#64748b', fontSize: 9, fontWeight: 600 }}
                                width={35}
                                domain={['auto', 'auto']}
                            />
                            <Tooltip
                                contentStyle={{
                                    borderRadius: '12px',
                                    border: 'none',
                                    boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
                                    padding: '12px',
                                    backgroundColor: 'white',
                                    fontSize: '12px'
                                }}
                                cursor={{ fill: 'rgba(148, 163, 184, 0.1)' }}
                                labelStyle={{ fontWeight: 700, marginBottom: '6px', color: '#1e293b', fontSize: '11px' }}
                                formatter={(value: number | undefined) => [
                                    `${value ?? '—'}${activeMetric?.unit ? ` ${activeMetric.unit}` : ''}`,
                                    activeMetric?.name || 'Value'
                                ]}
                            />
                            {activeMetric && (
                                <Bar
                                    dataKey={activeMetric.key}
                                    name={activeMetric.name}
                                    fill={activeMetric.color}
                                    radius={[6, 6, 0, 0]}
                                    maxBarSize={56}
                                    animationDuration={700}
                                />
                            )}
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </motion.div>

            {/* OLD CARDS - TO BE REMOVED */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" style={{ display: 'none' }}>
                {(() => {
                    const getParameterData = (paramKey: string) => {
                        return chartData.map(d => ({
                            date: d.date,
                            value: d[paramKey]
                        })).filter(d => d.value !== null);
                    };

                    const getLatestValue = (paramKey: string) => {
                        const data = getParameterData(paramKey);
                        return data.length > 0 ? data[data.length - 1].value : null;
                    };

                    const getTrendDirection = (paramKey: string) => {
                        const data = getParameterData(paramKey);
                        if (data.length < 2) return 'stable';
                        const first = data[0].value as number;
                        const last = data[data.length - 1].value as number;
                        if (last < first) return 'down';
                        if (last > first) return 'up';
                        return 'stable';
                    };

                    const metrics = [
                        {
                            key: 'glucose',
                            name: 'Blood Glucose',
                            unit: 'mg/dL',
                            color: '#ec4899',
                            bgGradient: 'from-pink-500 to-pink-600',
                            icon: Droplets,
                            goodTrend: 'down'
                        },
                        {
                            key: 'bp',
                            name: 'Blood Pressure',
                            unit: 'mmHg',
                            color: '#10b981',
                            bgGradient: 'from-emerald-500 to-emerald-600',
                            icon: Heart,
                            goodTrend: 'stable'
                        },
                        {
                            key: 'cholesterol',
                            name: 'Cholesterol',
                            unit: 'mg/dL',
                            color: '#f43f5e',
                            bgGradient: 'from-rose-500 to-rose-600',
                            icon: Activity,
                            goodTrend: 'down'
                        },
                        {
                            key: 'hba1c',
                            name: 'HbA1c',
                            unit: '%',
                            color: '#8b5cf6',
                            bgGradient: 'from-purple-500 to-purple-600',
                            icon: FlaskConical,
                            goodTrend: 'down'
                        },
                    ];

                    return metrics.map(metric => {
                        const data = getParameterData(metric.key);
                        const latestValue = getLatestValue(metric.key);
                        const trend = getTrendDirection(metric.key);
                        const Icon = metric.icon;

                        if (data.length === 0) return null;

                        const isGoodTrend = (trend === metric.goodTrend) || (trend === 'stable');

                        return (
                            <motion.div
                                key={metric.key}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm hover:shadow-md transition-shadow"
                            >
                                {/* Header */}
                                <div className="flex items-center justify-between mb-3">
                                    <div className={`p-2 bg-gradient-to-br ${metric.bgGradient} rounded-xl shadow-sm`}>
                                        <Icon className="w-5 h-5 text-white" />
                                    </div>
                                    {trend !== 'stable' && (
                                        <div className={`flex items-center gap-1 px-2 py-1 rounded-full ${isGoodTrend ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                            {trend === 'down' ? (
                                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                                                </svg>
                                            ) : (
                                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                                                </svg>
                                            )}
                                            <span className="text-[10px] font-bold">{isGoodTrend ? 'Good' : 'Alert'}</span>
                                        </div>
                                    )}
                                </div>

                                {/* Value */}
                                <div className="mb-2">
                                    <p className="text-xs text-slate-500 font-medium mb-1">{metric.name}</p>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-2xl font-black text-slate-900">{latestValue}</span>
                                        <span className="text-xs text-slate-400 font-medium">{metric.unit}</span>
                                    </div>
                                </div>

                                {/* Mini Sparkline */}
                                <div className="h-12 -mx-2">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={data}>
                                            <Line
                                                type="monotone"
                                                dataKey="value"
                                                stroke={metric.color}
                                                strokeWidth={2}
                                                dot={false}
                                                animationDuration={1000}
                                            />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>

                                {/* Date Range */}
                                <p className="text-[10px] text-slate-400 mt-2 text-center">
                                    {data[0].date} → {data[data.length - 1].date}
                                </p>
                            </motion.div>
                        );
                    });
                })()}
            </div>

            {/* History List */}
            <div className="space-y-3 sm:space-y-4">
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 px-1">Detailed Reports</h3>

                {groupedHistory.map((group, groupIdx) => {
                    // Deduplicate records in this group by parameterName (keep last/latest per name)
                    const dedupMap = new Map<string, any>();
                    group.records.forEach((r: any) => {
                        dedupMap.set(r.parameterName?.toLowerCase(), r);
                    });
                    const uniqueRecords = Array.from(dedupMap.values());

                    // Use local state for analysis (keyed by date)
                    const analysis = localAnalyses[group.date];
                    const isAnalyzing = analyzingIds[group.date] || false;
                    const patientId = group.records[0]?.patientId || '';

                    return (
                        <motion.div
                            key={group.date}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: groupIdx * 0.1 }}
                            className="bg-white rounded-xl sm:rounded-2xl border border-slate-100 shadow-sm overflow-hidden"
                        >
                            <div className="p-3 sm:p-4">
                                <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-teal-50 rounded-lg text-teal-600">
                                            <Calendar className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm sm:text-base font-bold text-slate-900">{group.fullDate}</h4>
                                            <p className="text-xs sm:text-sm text-slate-500">{uniqueRecords.length} Parameter{uniqueRecords.length !== 1 ? 's' : ''} Tested</p>
                                        </div>
                                    </div>
                                    {/* AI Analysis button - only show on desktop */}
                                    <button
                                        className="hidden sm:flex group relative px-4 py-2 bg-white/80 backdrop-blur-md border border-teal-200/50 hover:border-teal-300 hover:bg-teal-50/50 text-teal-700 hover:text-teal-800 rounded-xl font-semibold text-sm transition-all duration-300 items-center gap-2 shadow-sm hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (analysis) {
                                                setVisibleAnalyses(prev => ({ ...prev, [group.date]: !prev[group.date] }));
                                            } else if (!isAnalyzing) {
                                                handleGenerateAnalysis(group.date, group.records, patientId);
                                            }
                                        }}
                                        disabled={isAnalyzing}
                                    >
                                        <FlaskConical className="w-4 h-4 group-hover:scale-110 transition-transform duration-300" />
                                        <span>{analysis ? (visibleAnalyses[group.date] ? 'Hide Analysis' : 'Show Analysis') : 'AI Analysis'}</span>
                                    </button>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 items-stretch">
                                    {uniqueRecords.map((record: any, idx: number) => {
                                        // Infer unit if missing
                                        const getUnit = (rec: any) => {
                                            if (rec.unit && rec.unit.trim() !== '') return rec.unit;
                                            const name = rec.parameterName?.toLowerCase() || '';
                                            if (name.includes('pressure')) return 'mmHg';
                                            if (name.includes('glucose') || name.includes('cholesterol')) return 'mg/dL';
                                            if (name.includes('hba1c')) return '%';
                                            return '';
                                        };
                                        const unit = getUnit(record);
                                        // Normalize status: default to 'Normal' if missing and value exists
                                        let statusValue = record.status?.toLowerCase() || '';
                                        if (!statusValue && record.value) {
                                            statusValue = 'normal';
                                        }

                                        const isAbnormal = statusValue.includes('high') || statusValue.includes('low') || statusValue.includes('critical');
                                        // If it's not abnormal and we have a status (which we forced), it's green.

                                        return (
                                            <div key={idx} className="bg-slate-50 rounded-lg sm:rounded-xl p-3 h-full flex flex-col justify-between hover:bg-slate-100 transition-colors">
                                                <div className="flex items-center gap-1.5 mb-2 text-slate-500 text-[10px] sm:text-xs font-medium">
                                                    {getParamIcon(record.parameterName)}
                                                    <span className="truncate" title={record.parameterName}>{record.parameterName}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1 mt-auto">
                                                    <span className={`text-base sm:text-lg font-black ${isAbnormal ? 'text-red-600' : 'text-emerald-600'
                                                        }`}>
                                                        {cleanValue(record.value)}
                                                    </span>
                                                    <span className="text-[10px] text-slate-400 font-medium">{unit}</span>
                                                </div>
                                                {/* Status Badge - Always Show Since We Default to Normal */}
                                                <div className={`mt-1 text-[9px] font-bold uppercase tracking-wider ${isAbnormal ? 'text-red-500' : 'text-emerald-500'}`}>
                                                    {statusValue}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* AI Analysis button - only show on mobile, after parameters */}
                                <div className="sm:hidden mt-3">
                                    <button
                                        className="w-full group relative px-4 py-2.5 bg-white/80 backdrop-blur-md border border-teal-200/50 hover:border-teal-300 hover:bg-teal-50/50 text-teal-700 hover:text-teal-800 rounded-lg font-semibold text-sm transition-all duration-300 flex items-center justify-center gap-2 shadow-sm hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (analysis) {
                                                setVisibleAnalyses(prev => ({ ...prev, [group.date]: !prev[group.date] }));
                                            } else if (!isAnalyzing) {
                                                handleGenerateAnalysis(group.date, group.records, patientId);
                                            }
                                        }}
                                        disabled={isAnalyzing}
                                    >
                                        <FlaskConical className="w-4 h-4 group-hover:scale-110 transition-transform duration-300" />
                                        <span>{analysis ? (visibleAnalyses[group.date] ? 'Hide Analysis' : 'Show Analysis') : 'AI Analysis'}</span>
                                    </button>
                                </div>
                            </div>

                            <AnimatePresence>
                                {(visibleAnalyses[group.date] || isAnalyzing) && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: "auto", opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        className="bg-gradient-to-br from-teal-50/50 to-white border-t border-slate-100"
                                    >
                                        <div className="p-5">
                                            <div className="flex items-start gap-4">
                                                <div className="flex-1 w-full">
                                                    <h5 className="font-bold text-slate-900 text-sm mb-4">AI Health Analysis</h5>

                                                    {isAnalyzing ? (
                                                        <div className="flex items-center gap-2 text-teal-600 py-4">
                                                            <Loader2 className="w-5 h-5 animate-spin" />
                                                            <span className="text-sm font-medium">Generating health insights...</span>
                                                        </div>
                                                    ) : analysis ? (
                                                        <>
                                                            <div
                                                                className="prose prose-sm max-w-none text-slate-600"
                                                                dangerouslySetInnerHTML={{ __html: sanitizeHtml(analysis) }}
                                                            />
                                                            <p className="mt-6 text-center text-xs text-slate-400 italic border-t border-slate-100 pt-4">
                                                                <span className="font-semibold">Disclaimer:</span> This analysis is AI-generated and for informational purposes only. Please consult a qualified healthcare professional for medical advice and treatment.
                                                            </p>
                                                        </>
                                                    ) : (
                                                        <div className="flex items-center gap-2 text-red-400 text-sm">
                                                            <span>Analysis unavailable.</span>
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleGenerateAnalysis(group.date, group.records, patientId);
                                                                }}
                                                                className="font-bold underline cursor-pointer hover:text-red-700 transition-colors"
                                                                disabled={isAnalyzing}
                                                            >
                                                                Retry
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </motion.div>
                    );
                })}
            </div>
        </div>
    );
}
