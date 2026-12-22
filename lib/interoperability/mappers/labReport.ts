import type {
    AbdmIdentifierInput,
    AbdmLabObservationInput,
    AbdmLabReportInput,
} from '../adapters/abdm';

export interface LabReportSourceRecord {
    id: string;
    fileName: string;
    reportDate?: string | Date | null;
    labName?: string | null;
    cloudinaryUrl?: string | null;
    extractedData?: unknown;
}

export interface PatientSourceRecord {
    id: string;
    name: string;
    gender?: string | null;
    dateOfBirth?: string | Date | null;
    customId?: string | null;
}

export interface PractitionerSourceRecord {
    id: string;
    name: string;
    licenseNumber?: string | null;
}

export interface LabReportMappingInput {
    report: LabReportSourceRecord;
    patient: PatientSourceRecord;
    practitioner?: PractitionerSourceRecord | null;
    facilityId?: string | null;
}

type ExtractedTest = {
    name?: unknown;
    testName?: unknown;
    value?: unknown;
    unit?: unknown;
    referenceRange?: unknown;
    status?: unknown;
    loincCode?: unknown;
    loincDisplay?: unknown;
};

type ExtractedGroup = {
    category?: unknown;
    tests?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function asNonEmptyString(value: unknown): string | undefined {
    if (typeof value !== 'string' && typeof value !== 'number') return undefined;
    const result = String(value).trim();
    return result || undefined;
}

function toIsoDate(value?: string | Date | null): string | undefined {
    if (!value) return undefined;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return undefined;
    return date.toISOString();
}

function toGender(value?: string | null): 'male' | 'female' | 'other' | 'unknown' | undefined {
    const normalized = value?.trim().toLowerCase();
    if (normalized === 'male' || normalized === 'm') return 'male';
    if (normalized === 'female' || normalized === 'f') return 'female';
    if (normalized === 'other') return 'other';
    if (normalized === 'unknown') return 'unknown';
    return undefined;
}

function toNumericValue(value: string): string | number {
    const numeric = Number(value);
    return Number.isFinite(numeric) && /^[-+]?\d+(\.\d+)?$/.test(value)
        ? numeric
        : value;
}

function extractTests(extractedData: unknown): ExtractedTest[] {
    if (Array.isArray(extractedData)) {
        return extractedData.filter(isRecord) as ExtractedTest[];
    }

    if (!isRecord(extractedData)) return [];

    const results = extractedData.results;
    if (!Array.isArray(results)) return [];

    const tests: ExtractedTest[] = [];
    for (const group of results) {
        if (!isRecord(group)) continue;
        const groupedTests = (group as ExtractedGroup).tests;
        if (Array.isArray(groupedTests)) {
            tests.push(...groupedTests.filter(isRecord) as ExtractedTest[]);
        } else if ('value' in group || 'testName' in group || 'name' in group) {
            tests.push(group as ExtractedTest);
        }
    }

    return tests;
}

function mapObservation(test: ExtractedTest, index: number, reportDate?: string): AbdmLabObservationInput | null {
    const name = asNonEmptyString(test.name) || asNonEmptyString(test.testName);
    if (!name) return null;

    const value = asNonEmptyString(test.value);
    const unit = asNonEmptyString(test.unit);
    const referenceRange = asNonEmptyString(test.referenceRange);
    const status = asNonEmptyString(test.status);
    const loincCode = asNonEmptyString(test.loincCode);
    const loincDisplay = asNonEmptyString(test.loincDisplay) || name;

    return {
        id: `${name}-${index}`,
        name,
        ...(loincCode
            ? { code: { system: 'http://loinc.org', code: loincCode, display: loincDisplay } }
            : {}),
        ...(value !== undefined ? { value: toNumericValue(value) } : {}),
        ...(unit ? { unit } : {}),
        ...(referenceRange ? { referenceRange } : {}),
        ...(status === 'final' || status === 'preliminary' || status === 'amended' || status === 'cancelled' || status === 'entered-in-error'
            ? { status }
            : {}),
        ...(reportDate ? { effectiveDateTime: reportDate } : {}),
    };
}

function patientIdentifiers(patient: PatientSourceRecord): AbdmIdentifierInput[] | undefined {
    if (!patient.customId) return undefined;

    return [{
        system: 'https://niraiva.health/patient-id',
        value: patient.customId,
    }];
}

export function mapLabReportToAbdmInput(input: LabReportMappingInput): AbdmLabReportInput {
    const reportDate = toIsoDate(input.report.reportDate);
    const tests = extractTests(input.report.extractedData);
    const observations = tests
        .map((test, index) => mapObservation(test, index, reportDate))
        .filter((observation): observation is AbdmLabObservationInput => Boolean(observation));
    const facilityName = input.report.labName?.trim() || 'Unspecified laboratory';

    return {
        kind: 'diagnostic-lab',
        patient: {
            id: input.patient.id,
            name: input.patient.name,
            gender: toGender(input.patient.gender),
            birthDate: toIsoDate(input.patient.dateOfBirth)?.slice(0, 10),
            identifiers: patientIdentifiers(input.patient),
        },
        report: {
            id: input.report.id,
            title: input.report.fileName,
            reportDate,
            status: 'final',
            ...(input.report.cloudinaryUrl
                ? { documentUrl: input.report.cloudinaryUrl, documentContentType: 'application/pdf' }
                : {}),
        },
        observations,
        facility: {
            id: input.facilityId || facilityName,
            name: facilityName,
        },
        ...(input.practitioner
            ? {
                practitioner: {
                    id: input.practitioner.id,
                    name: input.practitioner.name,
                    ...(input.practitioner.licenseNumber
                        ? { identifiers: [{ value: input.practitioner.licenseNumber }] }
                        : {}),
                },
            }
            : {}),
    };
}
