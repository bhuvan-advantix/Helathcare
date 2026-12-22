import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { mapLabReportToAbdmInput } from '../lib/interoperability/mappers/labReport.ts';
import { createAbdmDiagnosticLabBundle } from '../lib/interoperability/adapters/abdm.ts';
import { validateAbdmDiagnosticLabBundle } from '../lib/interoperability/validation.ts';

const source = mapLabReportToAbdmInput({
    report: {
        id: 'synthetic-report-001',
        fileName: 'synthetic-cbc.pdf',
        reportDate: '2026-12-21',
        labName: 'Synthetic Demo Laboratory',
        cloudinaryUrl: 'https://example.invalid/synthetic-cbc.pdf',
        extractedData: {
            results: [{
                category: 'Complete Blood Count',
                tests: [
                    {
                        name: 'Hemoglobin',
                        value: '12.4',
                        unit: 'g/dL',
                        referenceRange: '12.0-16.0',
                        loincCode: '718-7',
                    },
                    {
                        name: 'White Blood Cell Count',
                        value: '6.8',
                        unit: '10*3/uL',
                        loincCode: '6690-2',
                    },
                ],
            }],
        },
    },
    patient: {
        id: 'synthetic-patient-001',
        name: 'Synthetic Patient',
        gender: 'female',
        dateOfBirth: '1990-05-20',
        customId: '#SYNTHETIC001',
    },
    practitioner: {
        id: 'synthetic-practitioner-001',
        name: 'Synthetic Practitioner',
        licenseNumber: 'SYNTHETIC-LICENSE',
    },
    facilityId: 'synthetic-facility-001',
});

const result = createAbdmDiagnosticLabBundle(source);
const localValidation = validateAbdmDiagnosticLabBundle(result);
const outputPath = path.join(process.env.TEMP || '.', 'niraiva-abdm-diagnostic-lab.synthetic.json');

await writeFile(outputPath, JSON.stringify(result.payload, null, 2), 'utf8');

console.log(JSON.stringify({
    outputPath,
    localValidation,
    entryCount: result.payload.entry.length,
    resourceTypes: result.payload.entry.map(entry => entry.resource.resourceType),
}, null, 2));

const validatorJar = process.env.FHIR_VALIDATOR_JAR;
if (!validatorJar) {
    console.log('Official validator skipped: set FHIR_VALIDATOR_JAR to a validator_cli.jar path.');
    process.exit(localValidation.valid ? 0 : 1);
}

const args = [
    '-jar',
    validatorJar,
    outputPath,
    '-version',
    '4.0.1',
    '-ig',
    'https://nrces.in/ndhm/fhir/r4',
];

const child = spawn('java', args, { stdio: 'inherit' });
child.on('exit', code => process.exit(code ?? 1));
