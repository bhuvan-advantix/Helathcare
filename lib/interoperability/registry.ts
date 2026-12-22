import {
    type InteroperabilityAdapter,
    type InteroperabilityContext,
    type InteroperabilityResult,
    type InteroperabilityStandard,
} from './types';

export class InteroperabilityAdapterNotFoundError extends Error {
    constructor(standard: InteroperabilityStandard) {
        super(
            `No interoperability adapter is registered for "${standard}". ` +
            'Register the adapter before enabling this standard.'
        );
        this.name = 'InteroperabilityAdapterNotFoundError';
    }
}

/** Registry used to switch standards without coupling domain code to a format. */
export class InteroperabilityRegistry {
    private readonly adapters = new Map<InteroperabilityStandard, InteroperabilityAdapter>();

    register(adapter: InteroperabilityAdapter): void {
        if (this.adapters.has(adapter.standard)) {
            throw new Error(`An interoperability adapter is already registered for "${adapter.standard}".`);
        }

        this.adapters.set(adapter.standard, adapter);
    }

    get(standard: InteroperabilityStandard): InteroperabilityAdapter {
        const adapter = this.adapters.get(standard);

        if (!adapter) {
            throw new InteroperabilityAdapterNotFoundError(standard);
        }

        return adapter;
    }

    has(standard: InteroperabilityStandard): boolean {
        return this.adapters.has(standard);
    }

    list(): InteroperabilityStandard[] {
        return [...this.adapters.keys()];
    }

    async export(
        standard: InteroperabilityStandard,
        input: unknown,
        context?: InteroperabilityContext,
    ): Promise<InteroperabilityResult> {
        return this.get(standard).export(input, context);
    }
}
