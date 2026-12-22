import {
    INTEROPERABILITY_STANDARDS,
    type InteroperabilityStandard,
} from './types';

const DEFAULT_STANDARD: InteroperabilityStandard = 'internal';

/**
 * Reads the active interoperability mode without changing database state.
 * Unsupported or missing configuration safely falls back to the internal mode.
 */
export function getConfiguredInteroperabilityStandard(): InteroperabilityStandard {
    const configured = process.env.INTEROPERABILITY_STANDARD?.trim().toLowerCase();

    return configured && isInteroperabilityStandard(configured)
        ? configured
        : DEFAULT_STANDARD;
}

export function isInteroperabilityStandard(value: string): value is InteroperabilityStandard {
    return (INTEROPERABILITY_STANDARDS as readonly string[]).includes(value);
}
