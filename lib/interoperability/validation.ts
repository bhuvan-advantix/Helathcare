import type { InteroperabilityResult } from './types';

export interface InteroperabilityValidationIssue {
    path: string;
    message: string;
}

export interface InteroperabilityValidationResult {
    valid: boolean;
    issues: InteroperabilityValidationIssue[];
}

type Resource = {
    resourceType?: unknown;
    id?: unknown;
    [key: string]: unknown;
};

type Bundle = {
    resourceType?: unknown;
    type?: unknown;
    entry?: Array<{ resource?: Resource }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function asBundle(payload: unknown): Bundle | null {
    return isRecord(payload) ? payload as Bundle : null;
}

/**
 * Performs deterministic, database-independent checks before profile validation.
 * This is not a replacement for the official ABDM FHIR validator.
 */
export function validateAbdmDiagnosticLabBundle(
    result: InteroperabilityResult,
): InteroperabilityValidationResult {
    const issues: InteroperabilityValidationIssue[] = [];
    const bundle = asBundle(result.payload);

    if (result.standard !== 'abdm') {
        issues.push({ path: 'result.standard', message: 'Expected the ABDM standard.' });
    }

    if (result.format !== 'application/fhir+json') {
        issues.push({ path: 'result.format', message: 'Expected application/fhir+json.' });
    }

    if (!bundle) {
        return {
            valid: false,
            issues: [{ path: 'payload', message: 'Payload must be a FHIR Bundle object.' }],
        };
    }

    if (bundle.resourceType !== 'Bundle') {
        issues.push({ path: 'payload.resourceType', message: 'Payload resourceType must be Bundle.' });
    }

    if (bundle.type !== 'document') {
        issues.push({ path: 'payload.type', message: 'ABDM clinical document bundles must have type=document.' });
    }

    const entries = Array.isArray(bundle.entry) ? bundle.entry : [];
    if (entries.length === 0) {
        issues.push({ path: 'payload.entry', message: 'Bundle must contain at least one entry.' });
    }

    const resourceKeys = new Set<string>();
    for (const [index, entry] of entries.entries()) {
        const resource = entry?.resource;
        if (!resource || typeof resource.resourceType !== 'string' || typeof resource.id !== 'string') {
            issues.push({
                path: `payload.entry[${index}].resource`,
                message: 'Every entry must contain a resourceType and id.',
            });
            continue;
        }

        const key = `${resource.resourceType}/${resource.id}`;
        if (resourceKeys.has(key)) {
            issues.push({
                path: `payload.entry[${index}].resource.id`,
                message: `Duplicate resource identifier: ${key}.`,
            });
        }
        resourceKeys.add(key);
    }

    const firstResource = entries[0]?.resource;
    if (firstResource?.resourceType !== 'Composition') {
        issues.push({
            path: 'payload.entry[0].resource',
            message: 'A document Bundle must begin with a Composition resource.',
        });
    }

    const requiredTypes = ['Patient', 'DiagnosticReport', 'Observation'];
    for (const resourceType of requiredTypes) {
        if (!entries.some(entry => entry.resource?.resourceType === resourceType)) {
            issues.push({
                path: 'payload.entry',
                message: `Diagnostic lab bundle is missing a ${resourceType} resource.`,
            });
        }
    }

    return { valid: issues.length === 0, issues };
}
