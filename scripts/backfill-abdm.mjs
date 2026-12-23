import 'dotenv/config';
import crypto from 'crypto';
import { createClient } from '@libsql/client';

const rawUrl = process.env.TURSO_DATABASE_URL || '';
const dbUrl = rawUrl.startsWith('libsql://')
    ? rawUrl.replace(/^libsql:\/\//, 'https://')
    : rawUrl;

const client = createClient({
    url: dbUrl,
    authToken: process.env.TURSO_AUTH_TOKEN,
});

const FHIR_PROFILE_BASE = 'https://nrces.in/ndhm/fhir/r4/StructureDefinition';

function hashPayload(payload) {
    return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

async function backfillHistoryAndLink(recordId, resourceType, resourceId, payload, hash, patientId, now) {
    const existing = await client.execute({
        sql: `SELECT id FROM fhir_resource_records WHERE resource_type = ? AND resource_id = ? AND version_id = '1' LIMIT 1`,
        args: [resourceType, resourceId],
    });
    const actualRecordId = existing.rows[0]?.id || recordId;

    await client.execute({
        sql: `INSERT OR IGNORE INTO fhir_resource_history (id, resource_record_id, resource_type, resource_id, version_id, payload_json, payload_hash, changed_by, change_reason, changed_at)
              VALUES (?, ?, ?, ?, '1', ?, ?, 'backfill', 'initial_sync', ?)`,
        args: [crypto.randomUUID(), actualRecordId, resourceType, resourceId, JSON.stringify(payload), hash, now],
    });
    if (patientId && resourceType !== 'Patient') {
        await client.execute({
            sql: `INSERT OR IGNORE INTO fhir_reference_links (id, source_resource_id, reference_path, reference_text, created_at)
                  VALUES (?, ?, 'subject.reference', ?, ?)`,
            args: [crypto.randomUUID(), actualRecordId, `Patient/${patientId}`, now],
        });
    }
}

async function backfill() {
    const now = Math.floor(Date.now() / 1000);

    // 1. Patients
    const patientsRes = await client.execute(`
        SELECT p.id, p.user_id, p.gender, p.dob, u.name
        FROM patients p
        LEFT JOIN users u ON u.id = p.user_id
    `);
    for (const row of patientsRes.rows) {
        const payload = {
            resourceType: 'Patient',
            id: row.id,
            name: [{ text: row.name || 'Patient' }],
            ...(row.gender ? { gender: row.gender } : {}),
            ...(row.dob ? { birthDate: row.dob } : {}),
        };
        const hash = hashPayload(payload);
        const patientRecordId = crypto.randomUUID();
        await client.execute({
            sql: `INSERT OR IGNORE INTO fhir_resource_records (id, resource_type, resource_id, fhir_version, profile_url, version_id, resource_status, source_table, source_record_id, patient_id, payload_json, payload_hash, last_updated, created_at, updated_at)
                  VALUES (?, 'Patient', ?, '4.0.1', ?, '1', 'active', 'patients', ?, ?, ?, ?, ?, ?, ?)`,
            args: [patientRecordId, row.id, `${FHIR_PROFILE_BASE}/Patient`, row.id, row.id, JSON.stringify(payload), hash, now, now, now],
        });
        await backfillHistoryAndLink(patientRecordId, 'Patient', row.id, payload, hash, null, now);
        await client.execute({
            sql: `INSERT OR IGNORE INTO abdm_resource_metadata (id, patient_id, resource_type, resource_id, profile_url, fhir_version, source_table, source_record_id, resource_status, resource_version, payload_hash, last_updated, created_at, updated_at)
                  VALUES (?, ?, 'Patient', ?, ?, '4.0.1', 'patients', ?, 'active', 1, ?, ?, ?, ?)`,
            args: [crypto.randomUUID(), row.id, row.id, `${FHIR_PROFILE_BASE}/Patient`, row.id, hash, now, now, now],
        });
    }
    console.log(`Synced ${patientsRes.rows.length} patients.`);

    // 2. Lab Reports
    const reportsRes = await client.execute(`SELECT id, patient_id, file_name, report_date, cloudinary_url FROM lab_reports`);
    for (const row of reportsRes.rows) {
        const payload = {
            resourceType: 'DiagnosticReport',
            id: row.id,
            status: 'final',
            code: { coding: [{ display: row.file_name }] },
            subject: { reference: `Patient/${row.patient_id}` },
        };
        const hash = hashPayload(payload);
        const diagRecordId = crypto.randomUUID();
        await client.execute({
            sql: `INSERT OR IGNORE INTO fhir_resource_records (id, resource_type, resource_id, fhir_version, profile_url, version_id, resource_status, source_table, source_record_id, patient_id, payload_json, payload_hash, last_updated, created_at, updated_at)
                  VALUES (?, 'DiagnosticReport', ?, '4.0.1', ?, '1', 'active', 'lab_reports', ?, ?, ?, ?, ?, ?, ?)`,
            args: [diagRecordId, row.id, `${FHIR_PROFILE_BASE}/DiagnosticReportLab`, row.id, row.patient_id, JSON.stringify(payload), hash, now, now, now],
        });
        await backfillHistoryAndLink(diagRecordId, 'DiagnosticReport', row.id, payload, hash, row.patient_id, now);
        const docId = crypto.randomUUID();
        const storageUri = row.cloudinary_url || `lab_reports/${row.id}`;
        await client.execute({
            sql: `INSERT OR IGNORE INTO abdm_documents (id, patient_id, document_type, mime_type, storage_uri, content_hash, status, created_at, updated_at)
                  VALUES (?, ?, 'DiagnosticReport', 'application/pdf', ?, ?, 'current', ?, ?)`,
            args: [docId, row.patient_id, storageUri, hash, now, now],
        });
        const existingDoc = await client.execute({
            sql: `SELECT id FROM abdm_documents WHERE content_hash = ? LIMIT 1`,
            args: [hash],
        });
        const actualDocId = existingDoc.rows[0]?.id || docId;
        await client.execute({
            sql: `INSERT OR IGNORE INTO abdm_document_versions (id, document_id, document_version, storage_uri, content_hash, mime_type, status, created_at)
                  VALUES (?, ?, 1, ?, ?, 'application/pdf', 'current', ?)`,
            args: [crypto.randomUUID(), actualDocId, storageUri, hash, now],
        });
    }
    console.log(`Synced ${reportsRes.rows.length} lab reports.`);

    // 3. Medications
    const medsRes = await client.execute(`SELECT id, patient_id, name, dosage, frequency, status FROM medications`);
    for (const row of medsRes.rows) {
        const payload = {
            resourceType: 'MedicationRequest',
            id: row.id,
            status: String(row.status || '').toLowerCase() === 'stopped' ? 'stopped' : 'active',
            intent: 'order',
            medicationCodeableConcept: { coding: [{ display: row.name }] },
            subject: { reference: `Patient/${row.patient_id}` },
        };
        const hash = hashPayload(payload);
        const medRecordId = crypto.randomUUID();
        await client.execute({
            sql: `INSERT OR IGNORE INTO fhir_resource_records (id, resource_type, resource_id, fhir_version, profile_url, version_id, resource_status, source_table, source_record_id, patient_id, payload_json, payload_hash, last_updated, created_at, updated_at)
                  VALUES (?, 'MedicationRequest', ?, '4.0.1', ?, '1', 'active', 'medications', ?, ?, ?, ?, ?, ?, ?)`,
            args: [medRecordId, row.id, `${FHIR_PROFILE_BASE}/MedicationRequest`, row.id, row.patient_id, JSON.stringify(payload), hash, now, now, now],
        });
        await backfillHistoryAndLink(medRecordId, 'MedicationRequest', row.id, payload, hash, row.patient_id, now);
        await client.execute({
            sql: `INSERT OR IGNORE INTO abdm_clinical_resources (id, resource_type, resource_id, patient_id, profile_url, fhir_version, resource_version, resource_status, source_table, source_record_id, payload_json, payload_hash, effective_at, last_updated, created_at, updated_at)
                  VALUES (?, 'MedicationRequest', ?, ?, ?, '4.0.1', 1, 'active', 'medications', ?, ?, ?, ?, ?, ?, ?)`,
            args: [crypto.randomUUID(), row.id, row.patient_id, `${FHIR_PROFILE_BASE}/MedicationRequest`, row.id, JSON.stringify(payload), hash, now, now, now, now],
        });
    }
    console.log(`Synced ${medsRes.rows.length} medications.`);

    // 4. Prescriptions / Encounters
    const rxRes = await client.execute(`SELECT id, patient_id FROM prescriptions`);
    for (const row of rxRes.rows) {
        const payload = {
            resourceType: 'Encounter',
            id: row.id,
            status: 'finished',
            class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' },
            subject: { reference: `Patient/${row.patient_id}` },
        };
        const hash = hashPayload(payload);
        const encRecordId = crypto.randomUUID();
        await client.execute({
            sql: `INSERT OR IGNORE INTO fhir_resource_records (id, resource_type, resource_id, fhir_version, profile_url, version_id, resource_status, source_table, source_record_id, patient_id, payload_json, payload_hash, last_updated, created_at, updated_at)
                  VALUES (?, 'Encounter', ?, '4.0.1', ?, '1', 'active', 'prescriptions', ?, ?, ?, ?, ?, ?, ?)`,
            args: [encRecordId, row.id, `${FHIR_PROFILE_BASE}/Encounter`, row.id, row.patient_id, JSON.stringify(payload), hash, now, now, now],
        });
        await backfillHistoryAndLink(encRecordId, 'Encounter', row.id, payload, hash, row.patient_id, now);
        await client.execute({
            sql: `INSERT OR IGNORE INTO abdm_encounters (id, patient_id, source_table, source_record_id, encounter_class, status, period_start, created_at, updated_at)
                  VALUES (?, ?, 'prescriptions', ?, 'AMB', 'finished', ?, ?, ?)`,
            args: [crypto.randomUUID(), row.patient_id, row.id, now, now, now],
        });
    }
    console.log(`Synced ${rxRes.rows.length} encounters.`);

    // 5. Doctors / Practitioners
    const doctorsRes = await client.execute(`
        SELECT d.id, d.license_number, d.degree, d.specialization, u.name
        FROM doctors d
        LEFT JOIN users u ON u.id = d.user_id
    `);
    for (const row of doctorsRes.rows) {
        const payload = {
            resourceType: 'Practitioner',
            id: row.id,
            name: [{ text: row.name || 'Doctor' }],
        };
        const hash = hashPayload(payload);
        const practRecordId = crypto.randomUUID();
        await client.execute({
            sql: `INSERT OR IGNORE INTO fhir_resource_records (id, resource_type, resource_id, fhir_version, profile_url, version_id, resource_status, source_table, source_record_id, payload_json, payload_hash, last_updated, created_at, updated_at)
                  VALUES (?, 'Practitioner', ?, '4.0.1', ?, '1', 'active', 'doctors', ?, ?, ?, ?, ?, ?)`,
            args: [practRecordId, row.id, `${FHIR_PROFILE_BASE}/Practitioner`, row.id, JSON.stringify(payload), hash, now, now, now],
        });
        await backfillHistoryAndLink(practRecordId, 'Practitioner', row.id, payload, hash, null, now);
        await client.execute({
            sql: `INSERT OR IGNORE INTO abdm_practitioners (id, doctor_id, name, professional_registration_number, qualification, specialization, verification_status, active, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, 'unverified', 1, ?, ?)`,
            args: [crypto.randomUUID(), row.id, row.name || 'Doctor', row.license_number || null, row.degree || null, row.specialization || null, now, now],
        });
    }
    console.log(`Synced ${doctorsRes.rows.length} practitioners.`);
}

backfill()
    .then(() => {
        console.log('ABDM backfill complete.');
        process.exit(0);
    })
    .catch((err) => {
        console.error('ABDM backfill failed:', err);
        process.exit(1);
    });
