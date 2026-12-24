import { getConfiguredInteroperabilityStandard, isInteroperabilityStandard } from './config';
import { abdmInteroperabilityAdapter } from './adapters/abdm';
import { internalInteroperabilityAdapter } from './adapters/internal';
import { fhirInteroperabilityAdapter } from './adapters/fhir';
import { InteroperabilityRegistry } from './registry';
import { db } from '@/db';
import { interoperabilitySettings } from '@/db/schema';
import { desc } from 'drizzle-orm';
import type {
    InteroperabilityAdapter,
    InteroperabilityContext,
    InteroperabilityResult,
    InteroperabilityStandard,
} from './types';

export * from './config';
export * from './registry';
export * from './types';
export * from './validation';
export * from './fhir-validation';
export * from './adapters/fhir';
export * from './mappers/labReport';
export * from './mappers/fhir';

export const interoperabilityRegistry = new InteroperabilityRegistry();
interoperabilityRegistry.register(internalInteroperabilityAdapter);
interoperabilityRegistry.register(abdmInteroperabilityAdapter);
interoperabilityRegistry.register(fhirInteroperabilityAdapter);

export function registerInteroperabilityAdapter(adapter: InteroperabilityAdapter): void {
    interoperabilityRegistry.register(adapter);
}

export function getInteroperabilityAdapter(standard: InteroperabilityStandard): InteroperabilityAdapter {
    return interoperabilityRegistry.get(standard);
}

export function getRegisteredInteroperabilityAdapters(): InteroperabilityAdapter[] {
    return interoperabilityRegistry.list().map(standard => interoperabilityRegistry.get(standard));
}

export function getRegisteredInteroperabilityStandards(): InteroperabilityStandard[] {
    return interoperabilityRegistry.list();
}

export async function exportWithInteroperabilityStandard(
    input: unknown,
    context?: InteroperabilityContext,
): Promise<InteroperabilityResult> {
    const [setting] = await db.select().from(interoperabilitySettings).orderBy(desc(interoperabilitySettings.updatedAt)).limit(1);
    const standard = setting && isInteroperabilityStandard(setting.activeStandard)
        ? setting.activeStandard
        : getConfiguredInteroperabilityStandard();
    return interoperabilityRegistry.export(standard, input, context);
}
