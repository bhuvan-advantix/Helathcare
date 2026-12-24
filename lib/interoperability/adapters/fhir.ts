import type {
    InteroperabilityAdapter,
    InteroperabilityContext,
    InteroperabilityResult,
} from '../types';

export const FHIR_R4_VERSION = '4.0.1';
export const FHIR_JSON_FORMAT = 'application/fhir+json';

export type FhirResource = {
    resourceType: string;
    id?: string;
    meta?: {
        versionId?: string;
        lastUpdated?: string;
        profile?: string[];
        [key: string]: unknown;
    };
    [key: string]: unknown;
};

export type FhirBundleType =
    | 'document'
    | 'message'
    | 'transaction'
    | 'transaction-response'
    | 'batch'
    | 'batch-response'
    | 'history'
    | 'searchset'
    | 'collection';

export interface FhirResourceInput {
    kind: 'fhir-resource';
    resource: FhirResource;
}

export interface FhirBundleInput {
    kind: 'fhir-bundle';
    type?: FhirBundleType;
    resources: FhirResource[];
    id?: string;
}

export type FhirExportInput = FhirResourceInput | FhirBundleInput | FhirResource;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isFhirResource(value: unknown): value is FhirResource {
    return isRecord(value) && typeof value.resourceType === 'string';
}

function resourceId(resource: FhirResource, index: number): string {
    if (resource.id) return resource.id;
    return `${resource.resourceType.toLowerCase()}-${index + 1}`;
}

function fullUrl(resource: FhirResource, index: number): string {
    return resource.id
        ? `${resource.resourceType}/${resource.id}`
        : `urn:uuid:${resourceId(resource, index)}`;
}

function withIdentity(resource: FhirResource, index: number): FhirResource {
    return resource.id ? resource : { ...resource, id: resourceId(resource, index) };
}

function normalizeBundle(input: FhirBundleInput): FhirResource {
    const resources = input.resources.map(withIdentity);
    return {
        resourceType: 'Bundle',
        ...(input.id ? { id: input.id } : {}),
        type: input.type || 'collection',
        timestamp: new Date().toISOString(),
        entry: resources.map((resource, index) => ({
            fullUrl: fullUrl(resource, index),
            resource,
        })),
    };
}

function normalizeInput(input: unknown): FhirResource {
    if (isRecord(input) && input.kind === 'fhir-resource' && isFhirResource(input.resource)) {
        return input.resource;
    }
    if (isRecord(input) && input.kind === 'fhir-bundle' && Array.isArray(input.resources)) {
        if (!input.resources.every(isFhirResource)) throw new Error('Every FHIR bundle resource must contain resourceType.');
        return normalizeBundle(input as unknown as FhirBundleInput);
    }
    if (isFhirResource(input)) return input;
    throw new Error('FHIR adapter input must be a FHIR resource or a fhir-bundle input.');
}

export function createFhirR4Result(input: unknown, context?: InteroperabilityContext): InteroperabilityResult {
    const payload = normalizeInput(input);
    return {
        standard: 'fhir',
        format: FHIR_JSON_FORMAT,
        version: `R4/${FHIR_R4_VERSION}`,
        payload,
        metadata: {
            fhirVersion: FHIR_R4_VERSION,
            resourceType: payload.resourceType,
            ...(payload.id ? { resourceId: payload.id } : {}),
            ...(context ? { context } : {}),
        },
    };
}

export const fhirInteroperabilityAdapter: InteroperabilityAdapter = {
    standard: 'fhir',
    label: 'Generic FHIR R4',
    supportedOperations: ['export'],
    async export(input: unknown, context?: InteroperabilityContext): Promise<InteroperabilityResult> {
        return createFhirR4Result(input, context);
    },
};
