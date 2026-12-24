/**
 * Adapter identifiers are intentionally open-ended. New standards are added by
 * registering an adapter, without changing the database column or this type.
 */
export type InteroperabilityStandard = string;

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
    readonly label?: string;
    readonly supportedOperations: readonly InteroperabilityOperation[];
    export(input: unknown, context?: InteroperabilityContext): Promise<InteroperabilityResult>;
}
