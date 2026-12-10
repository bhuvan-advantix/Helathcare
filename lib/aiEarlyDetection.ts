export interface EarlyRiskFlag {
    id: string;
    domain: 'Renal & Nephrology' | 'Cardiovascular' | 'Endocrine & Thyroid' | 'Hepatic & Metabolic' | 'Oncology' | 'Pulmonary';
    disease: string;
    severity: 'Critical' | 'Elevated' | 'Moderate' | 'Mild';
    indicators: string[];
    trend1Year?: string;
    recommendedSpecialist: string;
    actionPlan: string;
}

export interface EarlyDetectionResult {
    overallRiskLevel: 'Critical Alert' | 'Elevated Risk' | 'Moderate Watch' | 'Normal Baseline' | 'Insufficient Data';
    riskScore: number | null; // 0 - 100, or null when there is insufficient data
    detectedRisks: EarlyRiskFlag[];
    notificationMessage: string;
    summaryText: string;
    disclaimer: string;
}

export function analyzePatientEarlyDetection(patientData: {
    chronicConditions?: string | null;
    lifestyle?: string | null;
    healthParameters?: Array<{ parameterName: string; value: string; unit?: string; status?: string; referenceRange?: string | null; testDate?: string }>;
    labReports?: Array<{ fileName?: string; analysis?: string; extractedData?: any; reportDate?: string }>;
    vitals?: Array<{ bloodPressure?: string; weight?: string; recordedAt?: any }>;
}): EarlyDetectionResult {
    const detectedRisks: EarlyRiskFlag[] = [];
    const params = patientData.healthParameters || [];
    const disclaimerText = '⚠️ MEDICAL DISCLAIMER: Niraiva AI Early Detection is an automated screening tool intended for early risk identification and preventive care. It does NOT provide a definitive diagnosis or replace clinical judgment. Please consult your physician or specialist for proper diagnosis and medical management.';

    if (params.length === 0) {
        return {
            overallRiskLevel: 'Insufficient Data',
            riskScore: null,
            detectedRisks,
            notificationMessage: 'Niraiva AI Early Detection: No health parameters are available for screening.',
            summaryText: 'Upload a lab report to run the screening.',
            disclaimer: disclaimerText,
        };
    }

    // Match parameter aliases as whole words so "AST" does not match "Fasting".
    const matchesName = (parameterName: string, aliases: string[]) => aliases.some(alias => {
        const escapedAlias = alias.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
        return new RegExp(`(^|[^a-z0-9])${escapedAlias}([^a-z0-9]|$)`, 'i').test(parameterName);
    });

    const getParams = (aliases: string[]) => params.filter(p => matchesName(p.parameterName, aliases));
    const getParam = (aliases: string[]) => getParams(aliases)[0];

    const compareToRange = (value: number, referenceRange: string): 'low' | 'high' | 'normal' | null => {
        const range = referenceRange.trim().replace(/\u2212|\u2013|\u2014/g, '-');
        const between = range.match(/^(-?\d+(?:\.\d+)?)\s*(?:-|to)\s*(-?\d+(?:\.\d+)?)$/i);
        if (between) {
            const low = parseFloat(between[1]);
            const high = parseFloat(between[2]);
            if (value < low) return 'low';
            if (value > high) return 'high';
            return 'normal';
        }

        const upper = range.match(/^(<|<=)\s*(-?\d+(?:\.\d+)?)$/);
        if (upper) {
            const max = parseFloat(upper[2]);
            return upper[1] === '<' ? (value < max ? 'normal' : 'high') : (value <= max ? 'normal' : 'high');
        }

        const lower = range.match(/^(>|>=)\s*(-?\d+(?:\.\d+)?)$/);
        if (lower) {
            const min = parseFloat(lower[2]);
            return lower[1] === '>' ? (value > min ? 'normal' : 'low') : (value >= min ? 'normal' : 'low');
        }

        return null;
    };

    // Helper to extract numeric value
    const parseNum = (valStr?: string) => {
        if (!valStr) return null;
        const match = valStr.match(/-?\d+(?:\.\d+)?/);
        const num = match ? parseFloat(match[0]) : NaN;
        return isNaN(num) ? null : num;
    };

    const getRangeStatus = (param: typeof params[number] | undefined, fallback: (value: number) => 'low' | 'high' | 'normal') => {
        const value = parseNum(param?.value);
        if (value === null) return null;
        if (param?.referenceRange?.trim()) return compareToRange(value, param.referenceRange);
        return fallback(value);
    };

    const hasOutOfRange = (status: 'low' | 'high' | 'normal' | null) => status === 'low' || status === 'high';

    const buildTrend = (aliases: string[], label: string) => {
        const dated = getParams(aliases)
            .filter(p => p.testDate && !Number.isNaN(new Date(p.testDate).getTime()) && p.value)
            .sort((a, b) => new Date(a.testDate!).getTime() - new Date(b.testDate!).getTime());
        if (dated.length < 2) return undefined;
        const first = dated[0];
        const last = dated[dated.length - 1];
        return `${label} changed from ${first.value}${first.unit ? ` ${first.unit}` : ''} on ${first.testDate} to ${last.value}${last.unit ? ` ${last.unit}` : ''} on ${last.testDate}.`;
    };

    // ── 1. RENAL & DIABETIC NEPHROPATHY DOMAIN ─────────────────────────────
    const hba1cParam = getParam(['hba1c', 'glycated hemoglobin', 'hemoglobin a1c']);
    const microAlbParam = getParam(['microalbumin', 'albuminuria', 'urine microalbumin']);
    const creatParam = getParam(['creatinine']);
    const egfrParam = getParam(['egfr', 'gfr']);
    const glucoseParam = getParam(['blood glucose', 'glucose', 'fasting blood sugar', 'fbs', 'random blood sugar', 'rbs']);

    const hba1cVal = parseNum(hba1cParam?.value);
    const microAlbVal = parseNum(microAlbParam?.value);
    const creatVal = parseNum(creatParam?.value);
    const egfrVal = parseNum(egfrParam?.value);
    const glucoseVal = parseNum(glucoseParam?.value);

    const hba1cStatus = getRangeStatus(hba1cParam, value => value >= 6.5 ? 'high' : 'normal');
    const microAlbStatus = getRangeStatus(microAlbParam, value => value >= 30 ? 'high' : 'normal');
    const creatStatus = getRangeStatus(creatParam, value => value >= 1.3 ? 'high' : 'normal');
    const egfrStatus = getRangeStatus(egfrParam, value => value < 90 ? 'low' : 'normal');
    const glucoseStatus = getRangeStatus(glucoseParam, value => value >= 126 ? 'high' : 'normal');

    if (
        hasOutOfRange(microAlbStatus) ||
        hasOutOfRange(creatStatus) ||
        hasOutOfRange(egfrStatus) ||
        hasOutOfRange(hba1cStatus) ||
        hasOutOfRange(glucoseStatus)
    ) {
        const indicators: string[] = [];
        if (microAlbVal !== null && hasOutOfRange(microAlbStatus)) indicators.push(`Urine Microalbumin: ${microAlbVal} mg/g (Reference: ${microAlbParam?.referenceRange || '<30'})`);
        if (creatVal !== null && hasOutOfRange(creatStatus)) indicators.push(`Serum Creatinine: ${creatVal} mg/dL (Reference: ${creatParam?.referenceRange || '0.7-1.3'})`);
        if (egfrVal !== null && hasOutOfRange(egfrStatus)) indicators.push(`eGFR: ${egfrVal} mL/min (Reference: ${egfrParam?.referenceRange || '>90'})`);
        if (hba1cVal !== null && hasOutOfRange(hba1cStatus)) indicators.push(`HbA1c: ${hba1cVal}% (Reference: ${hba1cParam?.referenceRange || '<6.5'})`);
        if (glucoseVal !== null && hasOutOfRange(glucoseStatus)) indicators.push(`Blood Glucose: ${glucoseVal} mg/dL (Reference: ${glucoseParam?.referenceRange || '<126'})`);

        let severity: EarlyRiskFlag['severity'] = 'Moderate';
        if ((!microAlbParam?.referenceRange && microAlbVal !== null && microAlbVal > 60) ||
            (!creatParam?.referenceRange && creatVal !== null && creatVal >= 1.4) ||
            (!egfrParam?.referenceRange && egfrVal !== null && egfrVal < 75) ||
            (!glucoseParam?.referenceRange && glucoseVal !== null && glucoseVal >= 200)) {
            severity = 'Elevated';
        }

        const trend1Year = buildTrend(
            microAlbParam ? ['microalbumin', 'albuminuria', 'urine microalbumin'] : creatParam ? ['creatinine'] : egfrParam ? ['egfr', 'gfr'] : hba1cParam ? ['hba1c', 'glycated hemoglobin', 'hemoglobin a1c'] : ['blood glucose', 'glucose', 'fasting blood sugar', 'fbs', 'random blood sugar', 'rbs'],
            'Renal marker'
        );

        detectedRisks.push({
            id: 'renal-diabetic-nephropathy',
            domain: 'Renal & Nephrology',
            disease: 'Early Diabetic Nephropathy & Chronic Kidney Risk',
            severity,
            indicators,
            ...(trend1Year ? { trend1Year } : {}),
            recommendedSpecialist: 'Nephrologist & Endocrinologist',
            actionPlan: 'Initiate ACE-i / ARB renal protection, strict glycemic control, and quarterly urine ACR monitoring.'
        });
    }

    // ── 2. CARDIOVASCULAR & HYPERTENSION DOMAIN ─────────────────────────────
    const bpParam = getParam(['blood pressure', 'bp']);
    const bpMatch = bpParam?.value.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)(?:\s*[a-zA-Z]+)?$/);
    const bpReference = bpParam?.referenceRange?.match(/^([^/]+)\s*\/\s*([^/]+)$/);
    const sysBP = bpMatch ? parseNum(bpMatch[1]) : null;
    const diaBP = bpMatch ? parseNum(bpMatch[2]) : null;
    const sysBPStatus = bpMatch
        ? bpReference ? compareToRange(sysBP!, bpReference[1]) : (sysBP! >= 135 ? 'high' : 'normal')
        : null;
    const diaBPStatus = bpMatch
        ? bpReference ? compareToRange(diaBP!, bpReference[2]) : (diaBP! >= 85 ? 'high' : 'normal')
        : null;
    const trigParam = getParam(['triglyceride', 'triglycerides']);
    const cholParam = getParam(['cholesterol']);

    const trigVal = parseNum(trigParam?.value);
    const cholVal = parseNum(cholParam?.value);
    const trigStatus = getRangeStatus(trigParam, value => value >= 200 ? 'high' : 'normal');
    const cholStatus = getRangeStatus(cholParam, value => value >= 220 ? 'high' : 'normal');

    if (
        hasOutOfRange(sysBPStatus) ||
        hasOutOfRange(diaBPStatus) ||
        hasOutOfRange(trigStatus) ||
        hasOutOfRange(cholStatus)
    ) {
        const indicators: string[] = [];
        if (sysBP !== null && diaBP !== null && (hasOutOfRange(sysBPStatus) || hasOutOfRange(diaBPStatus))) indicators.push(`Resting BP: ${sysBP}/${diaBP} mmHg (Reference: ${bpParam?.referenceRange || 'below 135/85'})`);
        if (trigVal !== null && hasOutOfRange(trigStatus)) indicators.push(`Triglycerides: ${trigVal} mg/dL (Reference: ${trigParam?.referenceRange || '<200'})`);
        if (cholVal !== null && hasOutOfRange(cholStatus)) indicators.push(`Total Cholesterol: ${cholVal} mg/dL (Reference: ${cholParam?.referenceRange || '<220'})`);

        const elevatedByFallback = (!bpParam?.referenceRange && ((sysBP !== null && sysBP >= 140) || (diaBP !== null && diaBP >= 90))) ||
            (!trigParam?.referenceRange && trigVal !== null && trigVal >= 250) ||
            (!cholParam?.referenceRange && cholVal !== null && cholVal >= 240);
        const trend1Year = buildTrend(
            bpParam ? ['blood pressure', 'bp'] : trigParam ? ['triglyceride', 'triglycerides'] : ['cholesterol'],
            bpParam ? 'Blood pressure' : trigParam ? 'Triglycerides' : 'Cholesterol'
        );

        detectedRisks.push({
            id: 'cardio-hypertension',
            domain: 'Cardiovascular',
            disease: 'Early Stage Hypertensive Heart & Vascular Risk',
            severity: elevatedByFallback ? 'Elevated' : 'Moderate',
            indicators,
            ...(trend1Year ? { trend1Year } : {}),
            recommendedSpecialist: 'Cardiologist',
            actionPlan: 'Dietary sodium restriction (<2g/day), ambulatory 24h BP monitoring, and lipid optimization.'
        });
    }

    // ── 3. ENDOCRINE & THYROID DOMAIN ─────────────────────────────────────
    const tshParam = getParam(['tsh', 'thyroid']);
    const ft4Param = getParam(['free t4', 'ft4']);

    const tshVal = parseNum(tshParam?.value);
    const ft4Val = parseNum(ft4Param?.value);
    const tshStatus = getRangeStatus(tshParam, value => value >= 4.5 ? 'high' : 'normal');
    const ft4Status = getRangeStatus(ft4Param, value => value < 0.9 ? 'low' : 'normal');

    if (hasOutOfRange(tshStatus) || hasOutOfRange(ft4Status)) {
        const indicators: string[] = [];
        if (tshVal !== null && hasOutOfRange(tshStatus)) indicators.push(`TSH: ${tshVal} uIU/mL (Reference: ${tshParam?.referenceRange || '0.45-4.5'})`);
        if (ft4Val !== null && hasOutOfRange(ft4Status)) indicators.push(`Free T4: ${ft4Val} ng/dL (Reference: ${ft4Param?.referenceRange || '0.8-1.8'})`);
        const trend1Year = buildTrend(tshParam ? ['tsh', 'thyroid'] : ['free t4', 'ft4'], tshParam ? 'TSH' : 'Free T4');

        detectedRisks.push({
            id: 'endocrine-thyroid',
            domain: 'Endocrine & Thyroid',
            disease: 'Subclinical Hypothyroidism & Thyroid Metabolic Shift',
            severity: (!tshParam?.referenceRange && tshVal !== null && tshVal >= 7.0) ? 'Elevated' : 'Moderate',
            indicators,
            ...(trend1Year ? { trend1Year } : {}),
            recommendedSpecialist: 'Endocrinologist',
            actionPlan: 'Evaluate Anti-TPO antibodies and consider low-dose Levothyroxine titration if symptomatic.'
        });
    }

    // ── 4. HEPATIC & METABOLIC STEATOSIS (NAFLD/LIVER) DOMAIN ──────────────
    const altParam = getParam(['alt', 'sgpt']);
    const astParam = getParam(['ast', 'sgot']);

    const altVal = parseNum(altParam?.value);
    const astVal = parseNum(astParam?.value);
    const altStatus = getRangeStatus(altParam, value => value >= 40 ? 'high' : 'normal');
    const astStatus = getRangeStatus(astParam, value => value >= 38 ? 'high' : 'normal');

    if (hasOutOfRange(altStatus) || hasOutOfRange(astStatus)) {
        const indicators: string[] = [];
        if (altVal !== null && hasOutOfRange(altStatus)) indicators.push(`ALT (SGPT): ${altVal} U/L (Reference: ${altParam?.referenceRange || '<40'})`);
        if (astVal !== null && hasOutOfRange(astStatus)) indicators.push(`AST (SGOT): ${astVal} U/L (Reference: ${astParam?.referenceRange || '<38'})`);
        const elevatedByFallback = (!altParam?.referenceRange && altVal !== null && altVal >= 60) ||
            (!astParam?.referenceRange && astVal !== null && astVal >= 60);
        const trend1Year = buildTrend(altParam ? ['alt', 'sgpt'] : ['ast', 'sgot'], altParam ? 'ALT' : 'AST');

        detectedRisks.push({
            id: 'hepatic-steatosis',
            domain: 'Hepatic & Metabolic',
            disease: 'Early Stage Metabolic Hepatic Steatosis (NAFLD)',
            severity: elevatedByFallback ? 'Elevated' : 'Moderate',
            indicators,
            ...(trend1Year ? { trend1Year } : {}),
            recommendedSpecialist: 'Hepatologist / Gastroenterologist',
            actionPlan: 'Abdominal ultrasound screening, metabolic lifestyle modifications, and alcohol/hepatotoxin avoidance.'
        });
    }

    // ── 5. ONCOLOGY & BIOMARKER SURVEILLANCE DOMAIN ────────────────────────
    const ca125Param = getParam(['ca 125', 'ca125']);
    const ceaParam = getParam(['cea']);
    const psaParam = getParam(['psa']);

    const ca125Val = parseNum(ca125Param?.value);
    const ceaVal = parseNum(ceaParam?.value);
    const psaVal = parseNum(psaParam?.value);
    const ca125Status = getRangeStatus(ca125Param, value => value > 35 ? 'high' : 'normal');
    const ceaStatus = getRangeStatus(ceaParam, value => value > 5 ? 'high' : 'normal');
    const psaStatus = getRangeStatus(psaParam, value => value > 4 ? 'high' : 'normal');

    if (hasOutOfRange(ca125Status) || hasOutOfRange(ceaStatus) || hasOutOfRange(psaStatus)) {
        const indicators: string[] = [];
        if (ca125Val !== null && hasOutOfRange(ca125Status)) indicators.push(`CA 125 Biomarker: ${ca125Val} U/mL (Reference: ${ca125Param?.referenceRange || '<35'})`);
        if (ceaVal !== null && hasOutOfRange(ceaStatus)) indicators.push(`CEA Biomarker: ${ceaVal} ng/mL (Reference: ${ceaParam?.referenceRange || '<5'})`);
        if (psaVal !== null && hasOutOfRange(psaStatus)) indicators.push(`PSA Biomarker: ${psaVal} ng/mL (Reference: ${psaParam?.referenceRange || '<4'})`);
        const trend1Year = buildTrend(
            ca125Param ? ['ca 125', 'ca125'] : ceaParam ? ['cea'] : ['psa'],
            ca125Param ? 'CA 125' : ceaParam ? 'CEA' : 'PSA'
        );

        detectedRisks.push({
            id: 'oncology-biomarker',
            domain: 'Oncology',
            disease: 'Advanced Biomarker & Tissue Malignancy Surveillance',
            severity: 'Critical',
            indicators,
            ...(trend1Year ? { trend1Year } : {}),
            recommendedSpecialist: 'Medical Oncologist',
            actionPlan: 'Immediate multidisciplinary tumor board (MDT) review and staging evaluation.'
        });
    }

    // Each flagged domain contributes by severity; the total is clamped to the 0-100 score range.
    const riskScore = Math.min(100, Math.max(0, detectedRisks.reduce((total, risk) => total + ({ Critical: 40, Elevated: 25, Moderate: 12, Mild: 5 }[risk.severity]), 0)));
    let overallRiskLevel: EarlyDetectionResult['overallRiskLevel'] = 'Normal Baseline';

    if (detectedRisks.some(r => r.severity === 'Critical')) {
        overallRiskLevel = 'Critical Alert';
    } else if (detectedRisks.some(r => r.severity === 'Elevated')) {
        overallRiskLevel = 'Elevated Risk';
    } else if (detectedRisks.length > 0) {
        overallRiskLevel = 'Moderate Watch';
    }

    const notificationMessage = detectedRisks.length > 0
        ? `Niraiva AI Early Detection Alert: ${detectedRisks.length} condition(s) flagged for clinical screening (${detectedRisks.map(r => r.disease.split('&')[0]).join(', ')}).`
        : 'Niraiva AI Surveillance: All health parameters are within normal baseline ranges.';

    const summaryText = detectedRisks.length > 0
        ? `AI screening detected early risk indicators in ${detectedRisks.map(r => r.domain).join(' & ')}. Recommended specialist follow-up advised.`
        : 'Health parameters show stable physiological baselines.';

    const disclaimer = '⚠️ MEDICAL DISCLAIMER: Niraiva AI Early Detection is an automated screening tool intended for early risk identification and preventive care. It does NOT provide a definitive diagnosis or replace clinical judgment. Please consult your physician or specialist for proper diagnosis and medical management.';

    return {
        overallRiskLevel,
        riskScore,
        detectedRisks,
        notificationMessage,
        summaryText,
        disclaimer
    };
}
