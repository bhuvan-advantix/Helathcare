import type { FhirResource } from '../adapters/fhir';

export type FhirCoding = { system?: string; code?: string; display?: string };
export type FhirReference = { reference: string; display?: string };

export function mapFhirPatient(input: { id: string; name: string; gender?: string; birthDate?: string; identifier?: Record<string, unknown>[] }): FhirResource {
    return { resourceType: 'Patient', id: input.id, ...(input.identifier ? { identifier: input.identifier } : {}), name: [{ text: input.name }], ...(input.gender ? { gender: input.gender } : {}), ...(input.birthDate ? { birthDate: input.birthDate } : {}) };
}

export function mapFhirPractitioner(input: { id: string; name: string; identifier?: Record<string, unknown>[] }): FhirResource {
    return { resourceType: 'Practitioner', id: input.id, ...(input.identifier ? { identifier: input.identifier } : {}), name: [{ text: input.name }] };
}

export function mapFhirOrganization(input: { id: string; name: string; type?: FhirCoding; identifier?: Record<string, unknown>[] }): FhirResource {
    return { resourceType: 'Organization', id: input.id, ...(input.identifier ? { identifier: input.identifier } : {}), ...(input.type ? { type: [{ coding: [input.type] }] } : {}), name: input.name };
}

export function mapFhirPractitionerRole(input: { id: string; practitioner: FhirReference; organization: FhirReference; code?: FhirCoding; active?: boolean }): FhirResource {
    return { resourceType: 'PractitionerRole', id: input.id, active: input.active ?? true, practitioner: input.practitioner, organization: input.organization, ...(input.code ? { code: [{ coding: [input.code] }] } : {}) };
}

export function mapFhirLocation(input: { id: string; name: string; managingOrganization?: FhirReference; status?: string; physicalType?: FhirCoding }): FhirResource {
    return { resourceType: 'Location', id: input.id, status: input.status || 'active', name: input.name, ...(input.managingOrganization ? { managingOrganization: input.managingOrganization } : {}), ...(input.physicalType ? { physicalType: { coding: [input.physicalType] } } : {}) };
}

export function mapFhirEncounter(input: { id: string; subject: FhirReference; classCode: string; status?: string; practitioner?: FhirReference; serviceProvider?: FhirReference; period?: { start?: string; end?: string }; type?: FhirCoding }): FhirResource {
    return { resourceType: 'Encounter', id: input.id, status: input.status || 'finished', class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: input.classCode }, subject: input.subject, ...(input.practitioner ? { participant: [{ individual: input.practitioner }] } : {}), ...(input.serviceProvider ? { serviceProvider: input.serviceProvider } : {}), ...(input.period ? { period: input.period } : {}), ...(input.type ? { type: [{ coding: [input.type] }] } : {}) };
}

export function mapFhirObservation(input: { id: string; subject: FhirReference; code: FhirCoding; value?: unknown; unit?: string; status?: string; encounter?: FhirReference; effectiveDateTime?: string; referenceRange?: string }): FhirResource {
    const value = typeof input.value === 'number' ? { valueQuantity: { value: input.value, ...(input.unit ? { unit: input.unit } : {}) } } : typeof input.value === 'string' ? { valueString: input.value } : {};
    return { resourceType: 'Observation', id: input.id, status: input.status || 'final', code: { coding: [input.code] }, subject: input.subject, ...(input.encounter ? { encounter: input.encounter } : {}), ...(input.effectiveDateTime ? { effectiveDateTime: input.effectiveDateTime } : {}), ...value, ...(input.referenceRange ? { referenceRange: [{ text: input.referenceRange }] } : {}) };
}

export function mapFhirDiagnosticReport(input: { id: string; subject: FhirReference; code: FhirCoding; result?: FhirReference[]; encounter?: FhirReference; status?: string; conclusion?: string }): FhirResource {
    return { resourceType: 'DiagnosticReport', id: input.id, status: input.status || 'final', code: { coding: [input.code] }, subject: input.subject, ...(input.encounter ? { encounter: input.encounter } : {}), ...(input.result ? { result: input.result } : {}), ...(input.conclusion ? { conclusion: input.conclusion } : {}) };
}

export function mapFhirSpecimen(input: { id: string; subject: FhirReference; type: FhirCoding; status?: string; collectionDateTime?: string }): FhirResource {
    return { resourceType: 'Specimen', id: input.id, status: input.status || 'available', type: { coding: [input.type] }, subject: input.subject, ...(input.collectionDateTime ? { collection: { collectedDateTime: input.collectionDateTime } } : {}) };
}

export function mapFhirMedication(input: { id: string; code: FhirCoding; status?: string; form?: FhirCoding }): FhirResource {
    return { resourceType: 'Medication', id: input.id, code: { coding: [input.code] }, status: input.status || 'active', ...(input.form ? { form: { coding: [input.form] } } : {}) };
}

export function mapFhirMedicationRequest(input: { id: string; subject: FhirReference; medication: FhirReference | FhirCoding; requester?: FhirReference; encounter?: FhirReference; status?: string; dosageInstruction?: Record<string, unknown>[] }): FhirResource {
    const medication = 'reference' in input.medication ? { medicationReference: input.medication } : { medicationCodeableConcept: { coding: [input.medication] } };
    return { resourceType: 'MedicationRequest', id: input.id, status: input.status || 'active', intent: 'order', ...medication, subject: input.subject, ...(input.requester ? { requester: input.requester } : {}), ...(input.encounter ? { encounter: input.encounter } : {}), ...(input.dosageInstruction ? { dosageInstruction: input.dosageInstruction } : {}) };
}

export function mapFhirCondition(input: { id: string; subject: FhirReference; code: FhirCoding; clinicalStatus?: FhirCoding; verificationStatus?: FhirCoding; onsetDateTime?: string }): FhirResource {
    return { resourceType: 'Condition', id: input.id, ...(input.clinicalStatus ? { clinicalStatus: { coding: [input.clinicalStatus] } } : {}), ...(input.verificationStatus ? { verificationStatus: { coding: [input.verificationStatus] } } : {}), code: { coding: [input.code] }, subject: input.subject, ...(input.onsetDateTime ? { onsetDateTime: input.onsetDateTime } : {}) };
}

export function mapFhirAllergyIntolerance(input: { id: string; patient: FhirReference; code: FhirCoding; clinicalStatus?: string; verificationStatus?: string; reaction?: Record<string, unknown>[] }): FhirResource {
    return { resourceType: 'AllergyIntolerance', id: input.id, patient: input.patient, code: { coding: [input.code] }, ...(input.clinicalStatus ? { clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical', code: input.clinicalStatus }] } } : {}), ...(input.verificationStatus ? { verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-verification', code: input.verificationStatus }] } } : {}), ...(input.reaction ? { reaction: input.reaction } : {}) };
}

export function mapFhirProcedure(input: { id: string; subject: FhirReference; code: FhirCoding; status?: string; performedDateTime?: string; performer?: FhirReference }): FhirResource {
    return { resourceType: 'Procedure', id: input.id, status: input.status || 'completed', code: { coding: [input.code] }, subject: input.subject, ...(input.performedDateTime ? { performedDateTime: input.performedDateTime } : {}), ...(input.performer ? { performer: [{ actor: input.performer }] } : {}) };
}

export function mapFhirDocumentReference(input: { id: string; subject: FhirReference; url: string; contentType: string; type: FhirCoding; author?: FhirReference[]; date?: string }): FhirResource {
    return { resourceType: 'DocumentReference', id: input.id, status: 'current', type: { coding: [input.type] }, subject: input.subject, ...(input.author ? { author: input.author } : {}), ...(input.date ? { date: input.date } : {}), content: [{ attachment: { url: input.url, contentType: input.contentType } }] };
}

export function mapFhirProvenance(input: { id: string; target: FhirReference[]; recorded: string; agent: FhirReference[]; entity?: FhirReference[] }): FhirResource {
    return { resourceType: 'Provenance', id: input.id, target: input.target, recorded: input.recorded, agent: input.agent.map(who => ({ who })), ...(input.entity ? { entity: input.entity.map(what => ({ role: 'source', what })) } : {}) };
}
