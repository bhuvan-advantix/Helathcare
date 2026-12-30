import type { InteroperabilityResult } from './types';

const FHIR_R4_VERSION = '4.0.1';
type FhirResource = {
    resourceType: string;
    id?: string;
    [key: string]: unknown;
};

export interface FhirValidationIssue {
    path: string;
    message: string;
}

export interface FhirValidationResult {
    valid: boolean;
    issues: FhirValidationIssue[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function resourceKey(resource: FhirResource): string {
    return `${resource.resourceType}/${resource.id}`;
}

function collectReferences(value: unknown, path = 'payload', output: Array<{ path: string; reference: string }> = []) {
    if (Array.isArray(value)) {
        value.forEach((item, index) => collectReferences(item, `${path}[${index}]`, output));
    } else if (isRecord(value)) {
        if (typeof value.reference === 'string' && Object.keys(value).some(key => key === 'reference')) {
            output.push({ path, reference: value.reference });
        }
        for (const [key, child] of Object.entries(value)) collectReferences(child, `${path}.${key}`, output);
    }
    return output;
}

/** Local structural checks. This is not a replacement for the HL7 validator. */
export function validateFhirR4Result(result: InteroperabilityResult): FhirValidationResult {
    const issues: FhirValidationIssue[] = [];
    if (result.standard !== 'fhir') issues.push({ path: 'standard', message: 'Expected the generic FHIR standard.' });
    if (result.format !== 'application/fhir+json') issues.push({ path: 'format', message: 'Expected application/fhir+json.' });
    if (!result.version.includes(FHIR_R4_VERSION)) issues.push({ path: 'version', message: `Expected FHIR R4 ${FHIR_R4_VERSION}.` });

    const payload = result.payload;
    if (!isRecord(payload) || typeof payload.resourceType !== 'string') {
        return { valid: false, issues: [...issues, { path: 'payload', message: 'Payload must be a FHIR resource.' }] };
    }

    const resource = payload as FhirResource;
    if (resource.id !== undefined && (typeof resource.id !== 'string' || resource.id.length === 0 || /\s/.test(resource.id))) {
        issues.push({ path: 'payload.id', message: 'FHIR resource id must be a non-empty string without whitespace.' });
    }

    if (resource.resourceType === 'Bundle') {
        if (typeof resource.type !== 'string') issues.push({ path: 'payload.type', message: 'Bundle.type is required.' });
        if (!Array.isArray(resource.entry)) issues.push({ path: 'payload.entry', message: 'Bundle.entry must be an array when present.' });
        else {
            const keys = new Set<string>();
            for (const [index, entry] of resource.entry.entries()) {
                if (!isRecord(entry) || !isRecord(entry.resource) || typeof entry.resource.resourceType !== 'string') {
                    issues.push({ path: `payload.entry[${index}]`, message: 'Bundle entry must contain a FHIR resource.' });
                    continue;
                }
                const child = entry.resource as FhirResource;
                if (!child.id) issues.push({ path: `payload.entry[${index}].resource.id`, message: 'Bundle resources require an id for local traceability.' });
                else if (keys.has(resourceKey(child))) issues.push({ path: `payload.entry[${index}].resource.id`, message: `Duplicate resource ${resourceKey(child)}.` });
                else keys.add(resourceKey(child));
            }
            for (const link of collectReferences(resource)) {
                const local = /^(Patient|Practitioner|PractitionerRole|Organization|Location|Encounter|Condition|Observation|DiagnosticReport|Specimen|Medication|MedicationRequest|AllergyIntolerance|Procedure|DocumentReference|Provenance)\/[A-Za-z0-9.-]+$/.test(link.reference);
                if (local && !keys.has(link.reference)) {
                    issues.push({ path: link.path, message: `Unresolved local reference: ${link.reference}.` });
                }
            }
        }
    }

    return { valid: issues.length === 0, issues };
}

export function validateFhirR4Resource(payload: unknown): FhirValidationResult {
    const issues: FhirValidationIssue[] = [];
    if (!isRecord(payload) || typeof payload.resourceType !== 'string' || !payload.resourceType.trim()) {
        return { valid: false, issues: [{ path: 'resourceType', message: 'FHIR resourceType is required.' }] };
    }
    const r = payload as FhirResource;
    if (!r.id || typeof r.id !== 'string' || /\s/.test(r.id)) {
        issues.push({ path: 'id', message: 'FHIR resource id must be a non-empty string without whitespace.' });
    }

    switch (r.resourceType) {
        case 'Patient':
            if (!Array.isArray(r.name) || r.name.length === 0) issues.push({ path: 'name', message: 'Patient.name is required.' });
            break;
        case 'Practitioner':
            if (!Array.isArray(r.name) || r.name.length === 0) issues.push({ path: 'name', message: 'Practitioner.name is required.' });
            break;
        case 'DiagnosticReport':
            if (typeof r.status !== 'string') issues.push({ path: 'status', message: 'DiagnosticReport.status is required.' });
            if (!isRecord(r.code)) issues.push({ path: 'code', message: 'DiagnosticReport.code is required.' });
            if (!isRecord(r.subject) || typeof r.subject.reference !== 'string') issues.push({ path: 'subject.reference', message: 'DiagnosticReport.subject.reference is required.' });
            break;
        case 'Observation':
            if (typeof r.status !== 'string') issues.push({ path: 'status', message: 'Observation.status is required.' });
            if (!isRecord(r.code)) issues.push({ path: 'code', message: 'Observation.code is required.' });
            if (!isRecord(r.subject) || typeof r.subject.reference !== 'string') issues.push({ path: 'subject.reference', message: 'Observation.subject.reference is required.' });
            break;
        case 'MedicationRequest':
            if (typeof r.status !== 'string') issues.push({ path: 'status', message: 'MedicationRequest.status is required.' });
            if (typeof r.intent !== 'string') issues.push({ path: 'intent', message: 'MedicationRequest.intent is required.' });
            if (!isRecord(r.subject) || typeof r.subject.reference !== 'string') issues.push({ path: 'subject.reference', message: 'MedicationRequest.subject.reference is required.' });
            break;
        case 'Encounter':
            if (typeof r.status !== 'string') issues.push({ path: 'status', message: 'Encounter.status is required.' });
            if (!isRecord(r.class)) issues.push({ path: 'class', message: 'Encounter.class is required.' });
            if (!isRecord(r.subject) || typeof r.subject.reference !== 'string') issues.push({ path: 'subject.reference', message: 'Encounter.subject.reference is required.' });
            break;
        case 'AllergyIntolerance':
            if (!isRecord(r.code)) issues.push({ path: 'code', message: 'AllergyIntolerance.code is required.' });
            if (!isRecord(r.patient) || typeof r.patient.reference !== 'string') issues.push({ path: 'patient.reference', message: 'AllergyIntolerance.patient.reference is required.' });
            break;
        case 'Condition':
            if (!isRecord(r.code)) issues.push({ path: 'code', message: 'Condition.code is required.' });
            if (!isRecord(r.subject) || typeof r.subject.reference !== 'string') issues.push({ path: 'subject.reference', message: 'Condition.subject.reference is required.' });
            break;
        case 'ServiceRequest':
            if (typeof r.status !== 'string') issues.push({ path: 'status', message: 'ServiceRequest.status is required.' });
            if (typeof r.intent !== 'string') issues.push({ path: 'intent', message: 'ServiceRequest.intent is required.' });
            if (!isRecord(r.subject) || typeof r.subject.reference !== 'string') issues.push({ path: 'subject.reference', message: 'ServiceRequest.subject.reference is required.' });
            break;
    }

    return { valid: issues.length === 0, issues };
}
