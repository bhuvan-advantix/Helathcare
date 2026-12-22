export const INTEROPERABILITY_STANDARDS = ['internal', 'abdm', 'fhir'] as const;

export type InteroperabilityStandard = (typeof INTEROPERABILITY_STANDARDS)[number];

export type InteroperabilityOperation = 'export' | 'validate';

export interface InteroperabilityContext {
    /** Optional caller or tenant context for future consent and audit integration. */
    requesterId?: string;
    facilityId?: string;
    correlationId?: string;
}

export interface InteroperabilityResult {
    standard: InteroperabilityStandard;
    format: string;
    version: string;
    payload: unknown;
    metadata?: Record<string, unknown>;
}

export interface InteroperabilityAdapter {
    readonly standard: InteroperabilityStandard;
    readonly supportedOperations: readonly InteroperabilityOperation[];
    export(input: unknown, context?: InteroperabilityContext): Promise<InteroperabilityResult>;
}
