import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const rawUrl = process.env.TURSO_DATABASE_URL || "";
const dbUrl = rawUrl.startsWith("libsql://")
    ? rawUrl.replace(/^libsql:\/\//, "https://")
    : rawUrl;

const client = createClient({
    url: dbUrl,
    authToken: process.env.TURSO_AUTH_TOKEN,
});

export const db = drizzle(client, { schema });

let pharmacySchemaEnsured = false;

export async function ensurePharmacySchema() {
    if (pharmacySchemaEnsured) return;
    await client.execute(`CREATE TABLE IF NOT EXISTS pharmacy_accounts (
        id TEXT PRIMARY KEY NOT NULL,
        pharmacy_name TEXT NOT NULL,
        contact_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        email_hash TEXT,
        password TEXT NOT NULL,
        phone TEXT NOT NULL,
        address TEXT NOT NULL,
        city TEXT NOT NULL,
        license_number TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        reviewed_at INTEGER,
        created_at INTEGER
    )`);
    await client.execute(`CREATE INDEX IF NOT EXISTS pharmacy_accounts_status_idx ON pharmacy_accounts(status)`);
    await client.execute(`CREATE INDEX IF NOT EXISTS pharmacy_accounts_city_status_idx ON pharmacy_accounts(city, status)`);
    const accountColumns = await client.execute("PRAGMA table_info('pharmacy_accounts')");
    if (!accountColumns.rows.some(row => String((row as Record<string, unknown>).name) === 'email_hash')) {
        await client.execute('ALTER TABLE pharmacy_accounts ADD COLUMN email_hash TEXT');
    }
    await client.execute('CREATE UNIQUE INDEX IF NOT EXISTS pharmacy_accounts_email_hash_unique ON pharmacy_accounts(email_hash)');
    await client.execute(`CREATE TABLE IF NOT EXISTS pharmacy_stock_lots (
        id TEXT PRIMARY KEY NOT NULL,
        pharmacy_id TEXT NOT NULL REFERENCES pharmacy_accounts(id) ON DELETE CASCADE,
        medicine_name TEXT NOT NULL,
        medicine_name_hash TEXT,
        strength TEXT NOT NULL DEFAULT '',
        form TEXT NOT NULL DEFAULT '',
        batch_number TEXT NOT NULL,
        expiry_date TEXT NOT NULL DEFAULT '',
        quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
        updated_at INTEGER,
        UNIQUE(pharmacy_id, medicine_name, strength, form, batch_number, expiry_date)
    )`);
    const stockColumns = await client.execute("PRAGMA table_info('pharmacy_stock_lots')");
    const existingStockColumns = new Set(stockColumns.rows.map(row => String((row as Record<string, unknown>).name)));
    if (!existingStockColumns.has('medicine_name_hash')) await client.execute('ALTER TABLE pharmacy_stock_lots ADD COLUMN medicine_name_hash TEXT');
    if (!existingStockColumns.has('medicine_code_system')) await client.execute('ALTER TABLE pharmacy_stock_lots ADD COLUMN medicine_code_system TEXT');
    if (!existingStockColumns.has('medicine_code')) await client.execute('ALTER TABLE pharmacy_stock_lots ADD COLUMN medicine_code TEXT');
    await client.execute(`CREATE INDEX IF NOT EXISTS pharmacy_stock_lots_medicine_idx ON pharmacy_stock_lots(medicine_name, strength, form, expiry_date)`);
    await client.execute(`CREATE INDEX IF NOT EXISTS pharmacy_stock_lots_code_idx ON pharmacy_stock_lots(medicine_code_system, medicine_code, strength, form, expiry_date)`);
    await client.execute(`CREATE INDEX IF NOT EXISTS pharmacy_stock_lots_name_hash_idx ON pharmacy_stock_lots(pharmacy_id, medicine_name_hash, strength, form, batch_number, expiry_date)`);
    await client.execute(`CREATE TABLE IF NOT EXISTS pharmacy_stock_audit (
        id TEXT PRIMARY KEY NOT NULL,
        pharmacy_id TEXT NOT NULL,
        actor_pharmacy_id TEXT NOT NULL,
        stock_lot_id TEXT,
        action TEXT NOT NULL,
        medicine_name TEXT NOT NULL,
        medicine_code_system TEXT,
        medicine_code TEXT,
        strength TEXT NOT NULL DEFAULT '',
        form TEXT NOT NULL DEFAULT '',
        batch_number TEXT NOT NULL DEFAULT '',
        expiry_date TEXT NOT NULL DEFAULT '',
        quantity_before INTEGER,
        quantity_after INTEGER,
        quantity_delta INTEGER,
        event_at INTEGER
    )`);
    await client.execute('CREATE INDEX IF NOT EXISTS pharmacy_stock_audit_pharmacy_time_idx ON pharmacy_stock_audit(pharmacy_id, event_at)');
    await client.execute('CREATE INDEX IF NOT EXISTS pharmacy_stock_audit_lot_time_idx ON pharmacy_stock_audit(stock_lot_id, event_at)');
    pharmacySchemaEnsured = true;
}


let labReportsSchemaEnsured = false;

export async function ensureLabReportsSchema() {
    if (labReportsSchemaEnsured) return;

    const tableInfo = await client.execute("PRAGMA table_info('lab_reports')");
    const existingColumns = new Set(
        tableInfo.rows.map((row) => String((row as Record<string, unknown>).name))
    );

    // Keep runtime DB aligned with current Drizzle schema for lab_reports.
    const expectedColumns: Array<{ name: string; type: string }> = [
        { name: "id", type: "TEXT" },
        { name: "patient_id", type: "TEXT" },
        { name: "file_name", type: "TEXT" },
        { name: "report_date", type: "TEXT" },
        { name: "lab_name", type: "TEXT" },
        { name: "patient_name", type: "TEXT" },
        { name: "doctor_name", type: "TEXT" },
        { name: "extracted_data", type: "TEXT" },
        { name: "raw_text", type: "TEXT" },
        { name: "analysis", type: "TEXT" },
        { name: "file_size", type: "INTEGER" },
        { name: "page_count", type: "INTEGER" },
        { name: "file_data", type: "TEXT" },
        { name: "cloudinary_url", type: "TEXT" },
        { name: "uploaded_at", type: "INTEGER" },
    ];

    if (existingColumns.size === 0) {
        await client.execute(`
            CREATE TABLE IF NOT EXISTS lab_reports (
                id TEXT PRIMARY KEY NOT NULL,
                patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
                file_name TEXT NOT NULL,
                report_date TEXT,
                lab_name TEXT,
                patient_name TEXT,
                doctor_name TEXT,
                extracted_data TEXT NOT NULL,
                raw_text TEXT,
                analysis TEXT,
                file_size INTEGER,
                page_count INTEGER,
                file_data TEXT,
                cloudinary_url TEXT,
                uploaded_at INTEGER
            )
        `);
    } else {
        for (const column of expectedColumns) {
            if (!existingColumns.has(column.name)) {
                await client.execute(
                    `ALTER TABLE lab_reports ADD COLUMN ${column.name} ${column.type}`
                );
            }
        }
    }

    await client.execute(`CREATE INDEX IF NOT EXISTS lab_reports_patient_uploaded_idx ON lab_reports(patient_id, uploaded_at)`);

    labReportsSchemaEnsured = true;
}

let aiTestResultsSchemaEnsured = false;

export async function ensureAiTestResultsSchema() {
    if (aiTestResultsSchemaEnsured) return;
    await client.execute(`
        CREATE TABLE IF NOT EXISTS ai_test_results (
            id TEXT PRIMARY KEY NOT NULL,
            lab_report_id TEXT NOT NULL REFERENCES lab_reports(id) ON DELETE CASCADE,
            patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
            result_type TEXT NOT NULL DEFAULT 'AI_TEST_RESULT',
            model_name TEXT NOT NULL,
            model_version TEXT,
            input_features TEXT NOT NULL,
            output TEXT NOT NULL,
            validation_status TEXT NOT NULL DEFAULT 'validated',
            created_at INTEGER
        )
    `);
    aiTestResultsSchemaEnsured = true;
}

// ── Medications schema guard ──────────────────────────────────────────────────
let medicationsSchemaEnsured = false;

export async function ensureMedicationsSchema() {
    if (medicationsSchemaEnsured) return;

    const tableInfo = await client.execute("PRAGMA table_info('medications')");
    const existingColumns = new Set(
        tableInfo.rows.map((row) => String((row as Record<string, unknown>).name))
    );

    if (!existingColumns.has('duration_days')) {
        await client.execute(
            `ALTER TABLE medications ADD COLUMN duration_days INTEGER`
        );
    }

    await client.execute(`CREATE INDEX IF NOT EXISTS medications_patient_status_idx ON medications(patient_id, status)`);

    medicationsSchemaEnsured = true;
}

// ── Prescriptions schema guard ─────────────────────────────────────────────────
let prescriptionsSchemaEnsured = false;

export async function ensurePrescriptionsSchema() {
    if (prescriptionsSchemaEnsured) return;

    const tableInfo = await client.execute("PRAGMA table_info('prescriptions')");
    const existingColumns = new Set(
        tableInfo.rows.map((row) => String((row as Record<string, unknown>).name))
    );

    if (existingColumns.size === 0) {
        await client.execute(`
            CREATE TABLE IF NOT EXISTS prescriptions (
                id TEXT PRIMARY KEY NOT NULL,
                patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
                doctor_id TEXT REFERENCES doctors(id) ON DELETE SET NULL,
                consultation_data TEXT NOT NULL,
                cloudinary_url TEXT NOT NULL,
                prescribed_at INTEGER
            )
        `);
    }

    prescriptionsSchemaEnsured = true;
}

// ── Check-In schema guard ───────────────────────────────────────────────────────
let checkinsSchemaEnsured = false;

export async function ensureCheckinsSchema() {
    if (checkinsSchemaEnsured) return;

    // Composite parent keys let the database enforce that both IDs belong to
    // the same patient/appointment, including on a clean runtime-created DB.
    await client.execute(`CREATE UNIQUE INDEX IF NOT EXISTS patients_id_user_id_unique ON patients(id, user_id)`);
    await client.execute(`CREATE UNIQUE INDEX IF NOT EXISTS timeline_events_id_user_id_unique ON timeline_events(id, user_id)`);

    // Pre-check-ins table
    const preInfo = await client.execute("PRAGMA table_info('pre_checkins')");
    if (preInfo.rows.length === 0) {
        await client.execute(`
            CREATE TABLE IF NOT EXISTS pre_checkins (
                id TEXT PRIMARY KEY NOT NULL,
                appointment_id TEXT NOT NULL,
                patient_id TEXT NOT NULL,
                patient_user_id TEXT NOT NULL,
                token TEXT NOT NULL UNIQUE,
                token_expires_at INTEGER NOT NULL,
                is_submitted INTEGER DEFAULT 0,
                submitted_at INTEGER,
                answers TEXT,
                created_at INTEGER,
                UNIQUE(appointment_id),
                FOREIGN KEY(patient_id, patient_user_id) REFERENCES patients(id, user_id) ON DELETE CASCADE,
                FOREIGN KEY(appointment_id, patient_user_id) REFERENCES timeline_events(id, user_id) ON DELETE CASCADE
            )
        `);
    }

    // Post-check-ins table
    const postInfo = await client.execute("PRAGMA table_info('post_checkins')");
    if (postInfo.rows.length === 0) {
        await client.execute(`
            CREATE TABLE IF NOT EXISTS post_checkins (
                id TEXT PRIMARY KEY NOT NULL,
                appointment_id TEXT NOT NULL,
                patient_id TEXT NOT NULL,
                patient_user_id TEXT NOT NULL,
                token TEXT NOT NULL UNIQUE,
                token_expires_at INTEGER NOT NULL,
                is_submitted INTEGER DEFAULT 0,
                submitted_at INTEGER,
                answers TEXT,
                email_sent_at INTEGER,
                created_at INTEGER,
                UNIQUE(appointment_id),
                FOREIGN KEY(patient_id, patient_user_id) REFERENCES patients(id, user_id) ON DELETE CASCADE,
                FOREIGN KEY(appointment_id, patient_user_id) REFERENCES timeline_events(id, user_id) ON DELETE CASCADE
            )
        `);
    }

    await client.execute(`CREATE INDEX IF NOT EXISTS pre_checkins_patient_idx ON pre_checkins(patient_id, patient_user_id)`);
    await client.execute(`CREATE INDEX IF NOT EXISTS post_checkins_patient_idx ON post_checkins(patient_id, patient_user_id)`);

    checkinsSchemaEnsured = true;
}

// ── Diabetes Records schema guard ───────────────────────────────────────────
let diabetesSchemaEnsured = false;

export async function ensureDiabetesSchema() {
    if (diabetesSchemaEnsured) return;

    const tableInfo = await client.execute("PRAGMA table_info('diabetes_records')");
    if (tableInfo.rows.length === 0) {
        await client.execute(`
            CREATE TABLE IF NOT EXISTS diabetes_records (
                id TEXT PRIMARY KEY NOT NULL,
                patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
                doctor_id TEXT REFERENCES doctors(id) ON DELETE SET NULL,
                hba1c TEXT NOT NULL,
                fasting_glucose TEXT,
                post_prandial_glucose TEXT,
                insulin_dosage TEXT,
                glycemic_variability TEXT,
                retinopathy_status TEXT DEFAULT 'Clear',
                nephropathy_status TEXT DEFAULT 'Normal',
                neuropathy_status TEXT DEFAULT 'None',
                notes TEXT,
                test_date TEXT NOT NULL,
                recorded_at INTEGER
            )
        `);
    }

    diabetesSchemaEnsured = true;
}

