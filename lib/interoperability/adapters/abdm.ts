import type {
    InteroperabilityAdapter,
    InteroperabilityContext,
    InteroperabilityResult,
} from '../types';

const ABDM_BASE_URL = 'https://nrces.in/ndhm/fhir/r4';
const DIAGNOSTIC_REPORT_PROFILE = `${ABDM_BASE_URL}/StructureDefinition/DiagnosticReportRecord`;
const DIAGNOSTIC_REPORT_LAB_PROFILE = `${ABDM_BASE_URL}/StructureDefinition/DiagnosticReportLab`;
const DOCUMENT_BUNDLE_PROFILE = `${ABDM_BASE_URL}/StructureDefinition/DocumentBundle`;
const OBSERVATION_PROFILE = `${ABDM_BASE_URL}/StructureDefinition/Observation`;
const DOCUMENT_REFERENCE_PROFILE = `${ABDM_BASE_URL}/StructureDefinition/DocumentReference`;
const PATIENT_PROFILE = `${ABDM_BASE_URL}/StructureDefinition/Patient`;
const ORGANIZATION_PROFILE = `${ABDM_BASE_URL}/StructureDefinition/Organization`;
const PRACTITIONER_PROFILE = `${ABDM_BASE_URL}/StructureDefinition/Practitioner`;

type FhirCoding = {
    system?: string;
    code?: string;
    display?: string;
};

type FhirReference = {
    reference: string;
    display?: string;
};

type FhirResource = {
    resourceType: string;
    id: string;
    meta?: { profile?: string[] };
    [key: string]: unknown;
};

export interface AbdmIdentifierInput {
    system?: string;
    value: string;
    type?: FhirCoding;
}

export interface AbdmLabObservationInput {
    id?: string;
    name: string;
    code?: FhirCoding;
    value?: string | number;
    unit?: string;
    referenceRange?: string;
    status?: 'final' | 'preliminary' | 'amended' | 'cancelled' | 'entered-in-error';
    effectiveDateTime?: string;
}

export interface AbdmLabReportInput {
    kind: 'diagnostic-lab';
    patient: {
        id: string;
        name: string;
        gender?: 'male' | 'female' | 'other' | 'unknown';
        birthDate?: string;
        identifiers?: AbdmIdentifierInput[];
    };
    report: {
        id: string;
        title: string;
        reportDate?: string;
        status?: 'registered' | 'partial' | 'preliminary' | 'final' | 'amended' | 'cancelled' | 'entered-in-error';
        code?: FhirCoding;
        conclusion?: string;
        documentUrl?: string;
        documentContentType?: string;
    };
    observations: AbdmLabObservationInput[];
    facility?: {
        id: string;
        name: string;
        identifiers?: AbdmIdentifierInput[];
    };
    practitioner?: {
        id: string;
        name: string;
        identifiers?: AbdmIdentifierInput[];
    };
}

function resourceId(prefix: string, value: string): string {
    const normalized = value
        .trim()
        .replace(/[^A-Za-z0-9.-]/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 56);

    return `${prefix}-${normalized || 'unknown'}`.slice(0, 64);
}

function reference(resourceType: string, id: string, display?: string): FhirReference {
    return {
        reference: `${resourceType}/${id}`,
        ...(display ? { display } : {}),
    };
}

function identifiers(values?: AbdmIdentifierInput[]): Record<string, unknown>[] | undefined {
    if (!values?.length) return undefined;

    return values.map(identifier => ({
        ...(identifier.type ? { type: { coding: [identifier.type] } } : {}),
        ...(identifier.system ? { system: identifier.system } : {}),
        value: identifier.value,
    }));
}

function buildPatient(input: AbdmLabReportInput): FhirResource {
    const id = resourceId('patient', input.patient.id);

    return {
        resourceType: 'Patient',
        id,
        meta: { profile: [PATIENT_PROFILE] },
        ...(identifiers(input.patient.identifiers) ? { identifier: identifiers(input.patient.identifiers) } : {}),
        name: [{ text: input.patient.name }],
        ...(input.patient.gender ? { gender: input.patient.gender } : {}),
        ...(input.patient.birthDate ? { birthDate: input.patient.birthDate } : {}),
    };
}

function buildOrganization(input: AbdmLabReportInput): FhirResource | undefined {
    if (!input.facility) return undefined;

    return {
        resourceType: 'Organization',
        id: resourceId('organization', input.facility.id),
        meta: { profile: [ORGANIZATION_PROFILE] },
        ...(identifiers(input.facility.identifiers) ? { identifier: identifiers(input.facility.identifiers) } : {}),
        name: input.facility.name,
    };
}

function buildPractitioner(input: AbdmLabReportInput): FhirResource | undefined {
    if (!input.practitioner) return undefined;

    return {
        resourceType: 'Practitioner',
        id: resourceId('practitioner', input.practitioner.id),
        meta: { profile: [PRACTITIONER_PROFILE] },
        ...(identifiers(input.practitioner.identifiers) ? { identifier: identifiers(input.practitioner.identifiers) } : {}),
        name: [{ text: input.practitioner.name }],
    };
}

function buildObservation(
    observation: AbdmLabObservationInput,
    patientId: string,
    reportDate?: string,
): FhirResource {
    const id = resourceId('observation', observation.id || observation.name);
    const value = observation.value;
    const valueQuantity = typeof value === 'number'
        ? {
            value,
            ...(observation.unit ? { unit: observation.unit } : {}),
        }
        : undefined;

    return {
        resourceType: 'Observation',
        id,
        meta: { profile: [OBSERVATION_PROFILE] },
        status: observation.status || 'final',
        category: [{ text: 'Laboratory' }],
        code: observation.code
            ? { coding: [observation.code], text: observation.name }
            : { text: observation.name },
        subject: reference('Patient', patientId),
        effectiveDateTime: observation.effectiveDateTime || reportDate,
        ...(valueQuantity
            ? { valueQuantity }
            : typeof value === 'string'
                ? { valueString: value }
                : {}),
        ...(observation.referenceRange
            ? { referenceRange: [{ text: observation.referenceRange }] }
            : {}),
    };
}

function buildDiagnosticReport(
    input: AbdmLabReportInput,
    patientId: string,
    observationIds: string[],
    organizationId?: string,
    practitionerId?: string,
): FhirResource {
    const id = resourceId('diagnostic-report', input.report.id);

    return {
        resourceType: 'DiagnosticReport',
        id,
        meta: { profile: [DIAGNOSTIC_REPORT_LAB_PROFILE] },
        status: input.report.status || 'final',
        code: input.report.code
            ? { coding: [input.report.code], text: input.report.title }
            : { text: input.report.title },
        subject: reference('Patient', patientId, input.patient.name),
        ...(input.report.reportDate ? { effectiveDateTime: input.report.reportDate } : {}),
        ...(organizationId ? { performer: [reference('Organization', organizationId)] } : {}),
        ...(practitionerId ? { resultsInterpreter: [reference('Practitioner', practitionerId)] } : {}),
        result: observationIds.map(id => reference('Observation', id)),
        ...(input.report.conclusion ? { conclusion: input.report.conclusion } : {}),
    };
}

function buildDocumentReference(input: AbdmLabReportInput, patientId: string): FhirResource | undefined {
    if (!input.report.documentUrl) return undefined;

    return {
        resourceType: 'DocumentReference',
        id: resourceId('document', input.report.id),
        meta: { profile: [DOCUMENT_REFERENCE_PROFILE] },
        status: 'current',
        type: { text: input.report.title },
        subject: reference('Patient', patientId, input.patient.name),
        date: input.report.reportDate,
        content: [{
            attachment: {
                url: input.report.documentUrl,
                contentType: input.report.documentContentType || 'application/pdf',
                title: input.report.title,
            },
        }],
    };
}

export function createAbdmDiagnosticLabBundle(
    input: AbdmLabReportInput,
    context?: InteroperabilityContext,
): InteroperabilityResult {
    const patient = buildPatient(input);
    const patientId = patient.id;
    const organization = buildOrganization(input);
    const practitioner = buildPractitioner(input);
    const observations = input.observations.map(observation =>
        buildObservation(observation, patientId, input.report.reportDate));
    const diagnosticReport = buildDiagnosticReport(
        input,
        patientId,
        observations.map(observation => observation.id),
        organization?.id,
        practitioner?.id,
    );
    const documentReference = buildDocumentReference(input, patientId);
    const compositionId = resourceId('composition', input.report.id);
    const resources: FhirResource[] = [
        patient,
        ...(organization ? [organization] : []),
        ...(practitioner ? [practitioner] : []),
        diagnosticReport,
        ...observations,
        ...(documentReference ? [documentReference] : []),
    ];

    const composition: FhirResource = {
        resourceType: 'Composition',
        id: compositionId,
        meta: { profile: [DIAGNOSTIC_REPORT_PROFILE] },
        status: 'final',
        type: { text: 'Diagnostic laboratory report' },
        subject: reference('Patient', patientId, input.patient.name),
        date: input.report.reportDate || new Date().toISOString(),
        title: input.report.title,
        ...(organization ? { custodian: reference('Organization', organization.id, input.facility?.name) } : {}),
        section: [{
            title: 'Diagnostic report',
            entry: [
                reference('DiagnosticReport', diagnosticReport.id, input.report.title),
                ...(documentReference
                    ? [reference('DocumentReference', documentReference.id, input.report.title)]
                    : []),
            ],
        }],
    };

    const bundleResources = [composition, ...resources];
    const bundle = {
        resourceType: 'Bundle',
        meta: { profile: [DOCUMENT_BUNDLE_PROFILE] },
        type: 'document',
        timestamp: new Date().toISOString(),
        identifier: {
            system: 'https://niraiva.health/interoperability/abdm',
            value: `diagnostic-report-${input.report.id}`,
        },
        entry: bundleResources.map(resource => ({
            fullUrl: `urn:uuid:${resource.resourceType}-${resource.id}`,
            resource,
        })),
    };

    return {
        standard: 'abdm',
        format: 'application/fhir+json',
        version: 'R4',
        payload: bundle,
        metadata: {
            profile: DIAGNOSTIC_REPORT_PROFILE,
            sourceReportId: input.report.id,
            ...(context ? { context } : {}),
        },
    };
}

function isAbdmLabInput(input: unknown): input is AbdmLabReportInput {
    return typeof input === 'object'
        && input !== null
        && (input as { kind?: unknown }).kind === 'diagnostic-lab';
}

export const abdmInteroperabilityAdapter: InteroperabilityAdapter = {
    standard: 'abdm',
    label: 'ABDM FHIR R4',
    supportedOperations: ['export'],

    async export(input: unknown, context?: InteroperabilityContext): Promise<InteroperabilityResult> {
        if (!isAbdmLabInput(input)) {
            throw new Error('The ABDM adapter currently supports only diagnostic-lab input.');
        }

        return createAbdmDiagnosticLabBundle(input, context);
    },
};
