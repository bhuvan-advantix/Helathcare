import { createFhirR4Result } from '../lib/interoperability/adapters/fhir.ts';
import { validateFhirR4Result } from '../lib/interoperability/fhir-validation.ts';

const result = createFhirR4Result({
  kind: 'fhir-bundle',
  type: 'collection',
  id: 'synthetic-fhir-r4-bundle',
  resources: [
    { resourceType: 'Patient', id: 'synthetic-patient', name: [{ text: 'Synthetic FHIR Patient' }] },
    {
      resourceType: 'Observation',
      id: 'synthetic-observation',
      status: 'final',
      code: { coding: [{ system: 'http://loinc.org', code: '718-7', display: 'Hemoglobin' }] },
      subject: { reference: 'Patient/synthetic-patient' },
      valueQuantity: { value: 13.2, unit: 'g/dL', system: 'http://unitsofmeasure.org', code: 'g/dL' },
    },
  ],
}, { correlationId: 'synthetic-fhir-r4-verification' });

const validation = validateFhirR4Result(result);
if (!validation.valid) {
  console.error(JSON.stringify(validation, null, 2));
  process.exit(1);
}

const bundle = result.payload;
console.log(JSON.stringify({
  standard: result.standard,
  version: result.version,
  format: result.format,
  resourceType: bundle.resourceType,
  entryCount: bundle.entry.length,
  localValidation: validation,
}, null, 2));
