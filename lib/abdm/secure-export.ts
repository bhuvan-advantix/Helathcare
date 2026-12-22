import type { InteroperabilityContext, InteroperabilityResult, InteroperabilityStandard } from '@/lib/interoperability/types';
import { getInteroperabilityAdapter } from '@/lib/interoperability';
import { requireAbdmConsent } from './consent';
import { recordAbdmAuditEvent } from './audit';

export async function exportWithAbdmAuthorization(
    standard: InteroperabilityStandard,
    input: unknown,
    authorization: { patientId: string; requesterId?: string; purpose: string; actorUserId?: string; requestId?: string },
    context?: InteroperabilityContext,
): Promise<InteroperabilityResult> {
    const consent = await requireAbdmConsent(authorization);
    try {
        const result = await getInteroperabilityAdapter(standard).export(input, {
            ...context, requesterId: authorization.requesterId, correlationId: authorization.requestId || context?.correlationId,
        });
        await recordAbdmAuditEvent({
            patientId: authorization.patientId, actorUserId: authorization.actorUserId, actorType: 'application',
            action: 'export', purpose: authorization.purpose, consentId: consent.id,
            requestId: authorization.requestId, resourceType: 'Bundle', outcome: 'success',
        });
        return result;
    } catch (error) {
        await recordAbdmAuditEvent({
            patientId: authorization.patientId, actorUserId: authorization.actorUserId, actorType: 'application',
            action: 'export', purpose: authorization.purpose, consentId: consent.id,
            requestId: authorization.requestId, resourceType: 'Bundle', outcome: 'failure',
            metadata: { error: error instanceof Error ? error.message : 'Unknown export error' },
        });
        throw error;
    }
}
