import 'dotenv/config';
import { createCipheriv, createHmac, randomBytes } from 'node:crypto';
import { createClient } from '@libsql/client';

const keyText = process.env.PHI_ENCRYPTION_KEY || process.env.ABDM_IDENTIFIER_ENCRYPTION_KEY;
if (!keyText) throw new Error('Set PHI_ENCRYPTION_KEY before running this migration.');
const key = /^[0-9a-f]{64}$/i.test(keyText) ? Buffer.from(keyText, 'hex') : Buffer.from(keyText, 'base64');
if (key.length !== 32) throw new Error('PHI_ENCRYPTION_KEY must decode to 32 bytes.');
if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) throw new Error('Turso credentials are required.');

const rawUrl = process.env.TURSO_DATABASE_URL;
const client = createClient({
    url: rawUrl.startsWith('libsql://') ? rawUrl.replace(/^libsql:\/\//, 'https://') : rawUrl,
    authToken: process.env.TURSO_AUTH_TOKEN,
});
const prefix = 'enc:v1:';

function encrypt(value) {
    if (value == null || String(value).startsWith(prefix)) return value;
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
    return `${prefix}${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${ciphertext.toString('base64url')}`;
}

function phoneHash(value) {
    if (!value) return null;
    const normalized = String(value).replace(/\D/g, '') || String(value).trim().toLowerCase();
    return createHmac('sha256', key).update(normalized).digest('hex');
}

async function ensureColumn(table, column, definition) {
    const info = await client.execute(`PRAGMA table_info('${table}')`);
    if (!info.rows.some((row) => row.name === column)) {
        await client.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
}

await ensureColumn('patients', 'phone_number_hash', 'TEXT');
await ensureColumn('patients', 'aadhaar_encrypted', 'TEXT');
await client.execute('CREATE INDEX IF NOT EXISTS patients_phone_hash_idx ON patients(phone_number_hash)');

// Date validation remains active for plaintext application writes, while encrypted
// values are opaque to SQLite and must pass through the encrypted Drizzle type.
await client.execute('DROP TRIGGER IF EXISTS patients_dob_validate_insert');
await client.execute(`CREATE TRIGGER patients_dob_validate_insert
BEFORE INSERT ON patients
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> '' AND NEW.dob NOT LIKE 'enc:v1:%'
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN SELECT RAISE(ABORT, 'Invalid or future patients.dob'); END`);
await client.execute('DROP TRIGGER IF EXISTS patients_dob_validate_update');
await client.execute(`CREATE TRIGGER patients_dob_validate_update
BEFORE UPDATE OF dob ON patients
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> '' AND NEW.dob NOT LIKE 'enc:v1:%'
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN SELECT RAISE(ABORT, 'Invalid or future patients.dob'); END`);
await client.execute('DROP TRIGGER IF EXISTS doctors_dob_validate_insert');
await client.execute(`CREATE TRIGGER doctors_dob_validate_insert
BEFORE INSERT ON doctors
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> '' AND NEW.dob NOT LIKE 'enc:v1:%'
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN SELECT RAISE(ABORT, 'Invalid or future doctors.dob'); END`);
await client.execute('DROP TRIGGER IF EXISTS doctors_dob_validate_update');
await client.execute(`CREATE TRIGGER doctors_dob_validate_update
BEFORE UPDATE OF dob ON doctors
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> '' AND NEW.dob NOT LIKE 'enc:v1:%'
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN SELECT RAISE(ABORT, 'Invalid or future doctors.dob'); END`);
await client.execute('DROP TRIGGER IF EXISTS lab_reports_report_date_validate_insert');
await client.execute(`CREATE TRIGGER lab_reports_report_date_validate_insert
BEFORE INSERT ON lab_reports
WHEN NEW.report_date IS NOT NULL AND trim(NEW.report_date) <> '' AND NEW.report_date NOT LIKE 'enc:v1:%'
 AND julianday(NEW.report_date) IS NULL
BEGIN SELECT RAISE(ABORT, 'Invalid lab_reports.report_date'); END`);
await client.execute('DROP TRIGGER IF EXISTS lab_reports_report_date_validate_update');
await client.execute(`CREATE TRIGGER lab_reports_report_date_validate_update
BEFORE UPDATE OF report_date ON lab_reports
WHEN NEW.report_date IS NOT NULL AND trim(NEW.report_date) <> '' AND NEW.report_date NOT LIKE 'enc:v1:%'
 AND julianday(NEW.report_date) IS NULL
BEGIN SELECT RAISE(ABORT, 'Invalid lab_reports.report_date'); END`);

const patientColumns = [
    'dob', 'phone_number', 'address', 'emergency_contact_name', 'emergency_contact_phone',
    'guardian_name', 'blood_group', 'height', 'weight', 'allergies', 'current_medications',
    'past_surgeries', 'chronic_conditions', 'lifestyle', 'medical_history',
];
const patientRows = await client.execute('SELECT * FROM patients');
for (const row of patientRows.rows) {
    const sets = [];
    const args = [];
    for (const column of patientColumns) {
        const value = row[column];
        if (value != null && !String(value).startsWith(prefix)) {
            sets.push(`${column} = ?`);
            args.push(encrypt(value));
        }
    }
    const address = row.address == null ? null : String(row.address);
    const match = address?.match(/(?:^|[,;]\s*)Aadhaar:\s*([0-9\s-]{12,20})/i);
    if (match && !row.aadhaar_encrypted) {
        sets.push('aadhaar_encrypted = ?');
        args.push(encrypt(match[1].replace(/\D/g, '')));
        const cleanAddress = address.replace(match[0], '').replace(/^\s*[,;]\s*|\s*[,;]\s*$/g, '').trim();
        sets.push('address = ?');
        args.push(encrypt(cleanAddress || ''));
    } else if (row.aadhaar_encrypted && !String(row.aadhaar_encrypted).startsWith(prefix)) {
        sets.push('aadhaar_encrypted = ?');
        args.push(encrypt(row.aadhaar_encrypted));
    }
    if (row.phone_number) {
        sets.push('phone_number_hash = ?');
        args.push(phoneHash(row.phone_number));
    }
    if (sets.length) {
        args.push(row.id);
        await client.execute({ sql: `UPDATE patients SET ${sets.join(', ')} WHERE id = ?`, args });
    }
}

const doctorColumns = ['dob', 'phone_number', 'address', 'emergency_contact_name', 'emergency_contact_phone', 'guardian_name'];
const doctorRows = await client.execute('SELECT * FROM doctors');
for (const row of doctorRows.rows) {
    const sets = [];
    const args = [];
    for (const column of doctorColumns) {
        if (row[column] != null && !String(row[column]).startsWith(prefix)) {
            sets.push(`${column} = ?`);
            args.push(encrypt(row[column]));
        }
    }
    if (sets.length) {
        args.push(row.id);
        await client.execute({ sql: `UPDATE doctors SET ${sets.join(', ')} WHERE id = ?`, args });
    }
}

const reportColumns = ['file_name', 'report_date', 'lab_name', 'patient_name', 'doctor_name', 'extracted_data', 'raw_text', 'analysis', 'file_data', 'cloudinary_url'];
const reportRows = await client.execute('SELECT * FROM lab_reports');
for (const row of reportRows.rows) {
    const sets = [];
    const args = [];
    for (const column of reportColumns) {
        if (row[column] != null && !String(row[column]).startsWith(prefix)) {
            sets.push(`${column} = ?`);
            args.push(encrypt(row[column]));
        }
    }
    if (sets.length) {
        args.push(row.id);
        await client.execute({ sql: `UPDATE lab_reports SET ${sets.join(', ')} WHERE id = ?`, args });
    }
}

for (const column of ['access_token', 'refresh_token', 'id_token']) {
    const rows = await client.execute(`SELECT provider, providerAccountId, ${column} AS value FROM accounts WHERE ${column} IS NOT NULL`);
    for (const row of rows.rows) {
        if (!String(row.value).startsWith(prefix)) {
            await client.execute({
                sql: `UPDATE accounts SET ${column} = ? WHERE provider = ? AND providerAccountId = ?`,
                args: [encrypt(row.value), row.provider, row.providerAccountId],
            });
        }
    }
}

console.log(JSON.stringify({
    patientsVisited: patientRows.rows.length,
    doctorsVisited: doctorRows.rows.length,
    labReportsVisited: reportRows.rows.length,
    message: 'Sensitive-column encryption migration completed.',
}));
await client.close();
