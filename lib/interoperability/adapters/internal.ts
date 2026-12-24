import type {
    InteroperabilityAdapter,
    InteroperabilityContext,
    InteroperabilityResult,
} from '../types';

/**
 * Pass-through adapter for the application's existing internal representation.
 * This is the safe default until a standards adapter is deliberately enabled.
 */
export const internalInteroperabilityAdapter: InteroperabilityAdapter = {
    standard: 'internal',
    label: 'Internal',
    supportedOperations: ['export'],

    async export(input: unknown, context?: InteroperabilityContext): Promise<InteroperabilityResult> {
        return {
            standard: 'internal',
            format: 'application/json',
            version: 'internal-v1',
            payload: input,
            metadata: context ? { ...context } : undefined,
        };
    },
};
