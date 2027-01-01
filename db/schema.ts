import { sqliteTable, text, integer, primaryKey, uniqueIndex, index, foreignKey } from 'drizzle-orm/sqlite-core';
import type { AdapterAccount } from 'next-auth/adapters';
import { v4 as uuidv4 } from 'uuid';
import { encryptedJson, encryptedText } from '@/lib/security/encrypted-fields';

export const users = sqliteTable('users', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    name: text('name'),
    email: text('email').notNull().unique(),
    emailVerified: integer('emailVerified', { mode: 'timestamp_ms' }),
    image: text('image'),
    password: text('password'), // For email/password authentication
    role: text('role').notNull().default('pending'), // 'patient' | 'doctor' | 'admin' | 'pending'
    isOnboarded: integer('is_onboarded', { mode: 'boolean' }).default(false),
    customId: text('custom_id').unique(), // #Nrivaa001
    isBanned: integer('is_banned', { mode: 'boolean' }).default(false), // Admin can ban any user
});

export const accounts = sqliteTable('accounts', {
    userId: text('userId')
        .notNull()
        .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<AdapterAccount['type']>().notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('providerAccountId').notNull(),
    refresh_token: encryptedText('refresh_token'),
    access_token: encryptedText('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: encryptedText('id_token'),
    session_state: text('session_state'),
}, (account) => ({
    compoundKey: primaryKey({
        columns: [account.provider, account.providerAccountId],
    }),
    userIndex: index('accounts_user_id_idx').on(account.userId),
}));

export const sessions = sqliteTable('sessions', {
    sessionToken: text('sessionToken').primaryKey(),
    userId: text('userId')
        .notNull()
        .references(() => users.id, { onDelete: 'cascade' }),
    expires: integer('expires', { mode: 'timestamp_ms' }).notNull(),
}, (t) => ({
    userIndex: index('sessions_user_id_idx').on(t.userId),
}));

export const verificationTokens = sqliteTable('verificationToken', {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: integer('expires', { mode: 'timestamp_ms' }).notNull(),
}, (vt) => ({
    compoundKey: primaryKey({
        columns: [vt.identifier, vt.token],
    }),
}));

// Role Specific Tables

export const patients = sqliteTable('patients', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),

    // Personal Details
    dateOfBirth: encryptedText('dob'),
    age: integer('age'),
    gender: text('gender'),
    phoneNumber: encryptedText('phone_number'),
    phoneNumberHash: text('phone_number_hash'),
    aadhaarEncrypted: encryptedText('aadhaar_encrypted'),
    address: encryptedText('address'),
    city: text('city'),
    maritalStatus: text('marital_status'),
    emergencyContactName: encryptedText('emergency_contact_name'),
    emergencyContactPhone: encryptedText('emergency_contact_phone'),
    guardianName: encryptedText('guardian_name'),
    guardianRelation: text('guardian_relation'),

    bloodGroup: encryptedText('blood_group'),
    height: encryptedText('height'),
    weight: encryptedText('weight'),
    pastSurgeries: encryptedText('past_surgeries'),
    lifestyle: encryptedText('lifestyle'),
    medicalHistory: encryptedText('medical_history'),

    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    userUnique: uniqueIndex('patients_user_id_unique').on(t.userId),
    patientOwnerUnique: uniqueIndex('patients_id_user_id_unique').on(t.id, t.userId),
    phoneHashIndex: index('patients_phone_hash_idx').on(t.phoneNumberHash),
}));

// Wrapped per-patient data keys let account deletion erase access to retained
// FHIR/ABDM payloads without deleting immutable resource/history rows.
export const patientPayloadKeys = sqliteTable('patient_payload_keys', {
    patientId: text('patient_id').primaryKey().references(() => patients.id, { onDelete: 'cascade' }),
    wrappedKey: text('wrapped_key').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()).notNull(),
});

export const doctors = sqliteTable('doctors', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),

    // Personal Details
    dateOfBirth: encryptedText('dob'),
    age: integer('age'),
    gender: text('gender'),
    phoneNumber: encryptedText('phone_number'),
    address: encryptedText('address'),
    city: text('city'),
    maritalStatus: text('marital_status'),
    emergencyContactName: encryptedText('emergency_contact_name'),
    emergencyContactPhone: encryptedText('emergency_contact_phone'),
    guardianName: encryptedText('guardian_name'),
    guardianRelation: text('guardian_relation'),

    // Professional Details
    specialization: text('specialization').notNull(),
    clinicName: text('clinic_name'),
    licenseNumber: text('license_number').notNull(),
    experienceYears: integer('experience_years'),
    degree: text('degree'),
    hospitalTiming: text('hospital_timing'),
    workingDays: text('working_days'),
    bio: text('bio'),

    // Admin Approval
    approvalStatus: text('approval_status').default('approved'), // 'pending' | 'approved' | 'rejected'

    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    userUnique: uniqueIndex('doctors_user_id_unique').on(t.userId),
}));

export const medications = sqliteTable('medications', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    name: encryptedText('name').notNull(),
    dosage: encryptedText('dosage'), // e.g. "500mg"
    purpose: encryptedText('purpose'), // Reason for taking
    startDate: text('start_date'), // YYYY-MM-DD
    frequency: encryptedText('frequency'), // e.g., "Daily", "Twice a day"
    durationDays: integer('duration_days'), // Number of days to take the medication (null = indefinite)
    status: text('status').default('Active'), // Active, Discontinued
    addedBy: text('added_by').default('Self'), // "Self" or "Dr. Name"
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    patientStatusIndex: index('medications_patient_status_idx').on(t.patientId, t.status),
}));

// Lab Reports Table
export const labReports = sqliteTable('lab_reports', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),

    // Report Metadata
    fileName: encryptedText('file_name').notNull(),
    reportDate: encryptedText('report_date'),
    labName: encryptedText('lab_name'),
    patientName: encryptedText('patient_name'),
    doctorName: encryptedText('doctor_name'),

    // Extracted Data (stored as JSON)
    extractedData: encryptedJson('extracted_data').notNull(),
    rawText: encryptedText('raw_text'),
    analysis: encryptedText('analysis'),

    // File Info
    fileSize: integer('file_size'), // in bytes
    pageCount: integer('page_count'),
    fileData: encryptedText('file_data'),
    cloudinaryUrl: encryptedText('cloudinary_url'),

    // Timestamps
    uploadedAt: integer('uploaded_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    patientDateIndex: index('lab_reports_patient_uploaded_idx').on(t.patientId, t.uploadedAt),
}));

// Separate, auditable output from the local early-detection model.
export const aiTestResults = sqliteTable('ai_test_results', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    labReportId: text('lab_report_id').notNull().references(() => labReports.id, { onDelete: 'cascade' }),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    resultType: text('result_type').notNull().default('AI_TEST_RESULT'),
    modelName: text('model_name').notNull(),
    modelVersion: text('model_version'),
    inputFeatures: text('input_features', { mode: 'json' }).notNull(),
    output: text('output', { mode: 'json' }).notNull(),
    validationStatus: text('validation_status').notNull().default('validated'),
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// Archive Table for Deleted Accounts
export const deletedAccounts = sqliteTable('deleted_accounts', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    originalUserId: encryptedText('original_user_id'),
    name: encryptedText('name'),
    email: encryptedText('email'),
    role: text('role'),
    customId: encryptedText('custom_id'),
    reason: text('reason'), // Optional reason for deletion
    deletedAt: integer('deleted_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),

    // Backup of key profile data (JSON stringified for simplicity or specific columns)
    profileSnapshot: encryptedJson('profile_snapshot'),
});

// Lab-derived measurements linked to uploaded reports. These are distinct from
// patient_vitals, which records point-in-time measurements captured by staff.
export const healthParameters = sqliteTable('health_parameters', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    labReportId: text('lab_report_id').references(() => labReports.id, { onDelete: 'cascade' }),

    // Parameter Details
    parameterName: text('parameter_name').notNull(), // e.g., "Blood Glucose", "Blood Pressure", "HbA1c", "Total Cholesterol"
    value: text('value').notNull(), // The actual value
    unit: text('unit'), // e.g., "mg/dL", "mmHg", "%"
    referenceRange: text('reference_range'), // e.g., "70-100"
    status: text('status'), // 'normal' | 'high' | 'low'

    // Test Date (from the lab report)
    testDate: text('test_date'), // Date when the test was conducted

    // Timestamps
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    patientDateIndex: index('health_parameters_patient_test_date_idx').on(t.patientId, t.testDate),
}));

// Support Tickets Table
export const supportTickets = sqliteTable('support_tickets', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    ticketNumber: text('ticket_number').notNull().unique(), // e.g., "TKT12345"

    // User Information
    userName: text('user_name').notNull(),
    userEmail: text('user_email').notNull(),

    // Issue Details
    selectedPage: text('selected_page').notNull(), // Which page has the issue
    message: text('message').notNull(), // User's detailed message

    // Status and Tracking
    status: text('status').notNull().default('open'), // 'open' | 'in_progress' | 'resolved' | 'closed'
    priority: text('priority').default('medium'), // 'low' | 'medium' | 'high' | 'urgent'

    // Timestamps
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
    resolvedAt: integer('resolved_at', { mode: 'timestamp' }),

    // Optional: Link to user if they're logged in
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
});

// Timeline Events Table
// Timeline Events Table
export const timelineEvents = sqliteTable('timeline_events', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'), // Optional details
    eventDate: text('event_date').notNull(), // YYYY-MM-DD or ISO string
    eventType: text('event_type').notNull(), // 'appointment' | 'test' | 'medication' | 'general' | 'surgery'
    status: text('status').default('pending'), // 'pending' | 'completed' | 'cancelled'

    // Optional Links
    reportId: text('report_id').references(() => labReports.id, { onDelete: 'set null' }), // Link to a lab report
    doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }), // Link to a doctor

    createdBy: text('created_by').default('patient'), // 'patient' | 'doctor' | 'system'

    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    userDateIndex: index('timeline_events_user_date_idx').on(t.userId, t.eventDate),
    doctorDateIndex: index('timeline_events_doctor_date_idx').on(t.doctorId, t.eventDate),
    appointmentOwnerUnique: uniqueIndex('timeline_events_id_user_id_unique').on(t.id, t.userId),
}));

// Doctor-Patient Relationship (Clinic Management)
export const doctorPatientRelations = sqliteTable('doctor_patient_relations', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    doctorId: text('doctor_id').notNull().references(() => doctors.id, { onDelete: 'cascade' }),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    addedAt: integer('added_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    uniqueRelation: uniqueIndex('doctor_patient_unique').on(t.doctorId, t.patientId),
}));

// Private Doctor Notes (Not visible to patients)
export const doctorPrivateNotes = sqliteTable('doctor_private_notes', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    doctorId: text('doctor_id').notNull().references(() => doctors.id, { onDelete: 'cascade' }),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    noteContent: text('note_content').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    patientIndex: index('doctor_private_notes_patient_idx').on(t.patientId, t.createdAt),
}));

// Structured Allergies (To support Stop/Resume/Hide)
export const patientAllergies = sqliteTable('patient_allergies', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    allergen: text('allergen').notNull(),
    severity: text('severity'), // 'Mild', 'Moderate', 'Severe'
    reaction: text('reaction'),
    status: text('status').default('active'), // 'active', 'stopped', 'hidden'
    addedBy: text('added_by').default('patient'), // 'patient' or 'doctor_id'
    doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }), // If added by doctor
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    patientStatusIndex: index('patient_allergies_patient_status_idx').on(t.patientId, t.status),
}));

// Structured Chronic Conditions (To support Stop/Resume/Hide)
export const patientConditions = sqliteTable('patient_conditions', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    conditionName: text('condition_name').notNull(),
    diagnosedDate: text('diagnosed_date'),
    status: text('status').default('active'), // 'active', 'stopped', 'hidden'
    addedBy: text('added_by').default('patient'),
    doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    patientStatusIndex: index('patient_conditions_patient_status_idx').on(t.patientId, t.status),
}));

// Patient Diagnostics — Doctor-created condition pathway & mind map
export const patientDiagnostics = sqliteTable('patient_diagnostics', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),

    // Condition this pathway is for
    conditionName: text('condition_name').notNull(),

    // Doctor's assessment
    conditionStatus: text('condition_status').default('stable'), // 'source_transcribed' | 'improving' | 'stable' | 'worsening'

    // JSON array of DiagnosticNode objects (the mind-map)
    nodes: text('nodes', { mode: 'json' }).$type<any[]>().notNull().default([]),

    // Free-text sections
    clinicalNotes: text('clinical_notes'),
    treatmentPlan: text('treatment_plan'),

    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// Lab Diagnostics Accounts (Separate login system, created by Admin)
export const labAccounts = sqliteTable('lab_accounts', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    labName: text('lab_name').notNull(),       // e.g., "Arathi Scans"
    email: text('email').notNull().unique(),   // Login email
    password: text('password').notNull(),      // Hashed password
    city: text('city'),
    phone: text('phone'),
    isActive: integer('is_active', { mode: 'boolean' }).default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// Staff Accounts (Front Desk / Nurse) — Separate login system, created by Admin
// Pharmacy partner accounts and stock listings. These remain internal tables until FHIR mapping is added.
export const pharmacyAccounts = sqliteTable('pharmacy_accounts', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    pharmacyName: encryptedText('pharmacy_name').notNull(),
    contactName: encryptedText('contact_name').notNull(),
    email: encryptedText('email').notNull(),
    emailHash: text('email_hash'),
    password: text('password').notNull(),
    phone: encryptedText('phone').notNull(),
    address: encryptedText('address').notNull(),
    city: text('city').notNull(),
    licenseNumber: encryptedText('license_number').notNull(),
    status: text('status').notNull().default('pending'),
    reviewedAt: integer('reviewed_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    statusIndex: index('pharmacy_accounts_status_idx').on(t.status),
    cityStatusIndex: index('pharmacy_accounts_city_status_idx').on(t.city, t.status),
    emailHashUnique: uniqueIndex('pharmacy_accounts_email_hash_unique').on(t.emailHash),
}));

export const pharmacyStock = sqliteTable('pharmacy_stock_lots', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    pharmacyId: text('pharmacy_id').notNull().references(() => pharmacyAccounts.id, { onDelete: 'cascade' }),
    medicineName: encryptedText('medicine_name').notNull(),
    medicineNameHash: text('medicine_name_hash'),
    medicineCodeSystem: text('medicine_code_system'),
    medicineCode: text('medicine_code'),
    strength: text('strength').notNull().default(''),
    form: text('form').notNull().default(''),
    batchNumber: text('batch_number').notNull(),
    expiryDate: text('expiry_date').notNull().default(''),
    quantity: integer('quantity').notNull().default(0),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    pharmacyMedicineBatchUnique: uniqueIndex('pharmacy_stock_lots_pharmacy_medicine_batch_unique').on(t.pharmacyId, t.medicineName, t.strength, t.form, t.batchNumber, t.expiryDate),
    medicineIndex: index('pharmacy_stock_lots_medicine_idx').on(t.medicineName, t.strength, t.form, t.expiryDate),
    medicineCodeIndex: index('pharmacy_stock_lots_code_idx').on(t.medicineCodeSystem, t.medicineCode, t.strength, t.form, t.expiryDate),
    medicineNameHashIndex: index('pharmacy_stock_lots_name_hash_idx').on(t.pharmacyId, t.medicineNameHash, t.strength, t.form, t.batchNumber, t.expiryDate),
}));

export const pharmacyStockAudit = sqliteTable('pharmacy_stock_audit', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    pharmacyId: text('pharmacy_id').notNull(),
    actorPharmacyId: text('actor_pharmacy_id').notNull(),
    stockLotId: text('stock_lot_id'),
    action: text('action').notNull(),
    medicineName: encryptedText('medicine_name').notNull(),
    medicineCodeSystem: text('medicine_code_system'),
    medicineCode: text('medicine_code'),
    strength: text('strength').notNull().default(''),
    form: text('form').notNull().default(''),
    batchNumber: text('batch_number').notNull().default(''),
    expiryDate: text('expiry_date').notNull().default(''),
    quantityBefore: integer('quantity_before'),
    quantityAfter: integer('quantity_after'),
    quantityDelta: integer('quantity_delta'),
    eventAt: integer('event_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    pharmacyTimeIndex: index('pharmacy_stock_audit_pharmacy_time_idx').on(t.pharmacyId, t.eventAt),
    lotTimeIndex: index('pharmacy_stock_audit_lot_time_idx').on(t.stockLotId, t.eventAt),
}));

export const staffAccounts = sqliteTable('staff_accounts', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    staffName: text('staff_name').notNull(),   // Full name of the staff member
    email: text('email').notNull().unique(),   // Login email
    password: text('password').notNull(),      // Hashed password
    role: text('role').notNull().default('staff'), // 'staff' (covers both front desk & nurse duties)
    hospitalName: text('hospital_name'),       // Which clinic/hospital they belong to
    phone: text('phone'),
    isActive: integer('is_active', { mode: 'boolean' }).default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// Patient vitals recorded by staff (BP, temp, weight, height, pulse, SpO2)
export const patientVitals = sqliteTable('patient_vitals', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    bloodPressure: text('blood_pressure'),     // e.g., "120/80"
    temperature: text('temperature'),          // e.g., "98.6°F"
    weight: text('weight'),                    // e.g., "65 kg"
    height: text('height'),                    // e.g., "170 cm"
    pulseRate: text('pulse_rate'),             // e.g., "72 bpm"
    spO2: text('spo2'),                        // e.g., "98%"
    recordedBy: text('recorded_by'),           // Staff name
    notes: text('notes'),                      // Any additional notes
    recordedAt: integer('recorded_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    patientRecordedIndex: index('patient_vitals_patient_recorded_idx').on(t.patientId, t.recordedAt),
}));

// Lab Orders — Doctor-ordered tests/injections (STAFF + LAB only, never shown to patient)
export const labOrders = sqliteTable('lab_orders', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),
    doctorName: text('doctor_name'),            // Display name of ordering doctor

    name: text('name').notNull(),               // e.g., "CBC", "Dexamethasone 4mg IV"
    type: text('type').notNull().default('lab'), // 'lab' | 'injection'
    notes: text('notes'),                       // Optional notes from doctor

    // Payment tracking
    isPaid: integer('is_paid', { mode: 'boolean' }).default(false),
    paidAt: integer('paid_at', { mode: 'timestamp' }),
    paidBy: text('paid_by'),                    // Staff name or Lab name that marked as paid

    orderedAt: integer('ordered_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
    orderedDate: text('ordered_date'),          // YYYY-MM-DD for easy filtering
}, (t) => ({
    patientOrderedIndex: index('lab_orders_patient_ordered_idx').on(t.patientId, t.orderedAt),
}));

// Prescriptions Table — Generated when doctor clicks "Save & Print"
export const prescriptions = sqliteTable('prescriptions', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),

    // Serialized consultation snapshot (JSON) — fully dynamic, never hardcoded
    consultationData: text('consultation_data', { mode: 'json' }).$type<any>().notNull(),

    // Cloudinary URL for the generated PDF
    cloudinaryUrl: text('cloudinary_url').notNull(),

    prescribedAt: integer('prescribed_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    patientPrescribedIndex: index('prescriptions_patient_prescribed_idx').on(t.patientId, t.prescribedAt),
}));

// Pre-Check-In Table — sent to patient 24 hrs before appointment (staff-booked or doctor follow-up only)
export const preCheckins = sqliteTable('pre_checkins', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    appointmentId: text('appointment_id').notNull(),
    patientId: text('patient_id').notNull(),
    patientUserId: text('patient_user_id').notNull(),

    // Secure token sent in email link — one-time use
    token: text('token').notNull().unique(),
    tokenExpiresAt: integer('token_expires_at', { mode: 'timestamp' }).notNull(),

    // Submission status
    isSubmitted: integer('is_submitted', { mode: 'boolean' }).default(false),
    submittedAt: integer('submitted_at', { mode: 'timestamp' }),

    // Form answers (JSON)
    answers: text('answers', { mode: 'json' }).$type<Record<string, any>>(),

    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    appointmentUnique: uniqueIndex('pre_checkins_appointment_unique').on(t.appointmentId),
    patientIndex: index('pre_checkins_patient_idx').on(t.patientId, t.patientUserId),
    patientOwnerForeignKey: foreignKey({
        name: 'pre_checkins_patient_owner_fk',
        columns: [t.patientId, t.patientUserId],
        foreignColumns: [patients.id, patients.userId],
    }).onDelete('cascade'),
    appointmentOwnerForeignKey: foreignKey({
        name: 'pre_checkins_appointment_owner_fk',
        columns: [t.appointmentId, t.patientUserId],
        foreignColumns: [timelineEvents.id, timelineEvents.userId],
    }).onDelete('cascade'),
}));

// Post-Check-In Table — sent to patient 2-3 days after completed appointment
export const postCheckins = sqliteTable('post_checkins', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    appointmentId: text('appointment_id').notNull(),
    patientId: text('patient_id').notNull(),
    patientUserId: text('patient_user_id').notNull(),

    // Secure token sent in email link — one-time use
    token: text('token').notNull().unique(),
    tokenExpiresAt: integer('token_expires_at', { mode: 'timestamp' }).notNull(),

    // Submission status
    isSubmitted: integer('is_submitted', { mode: 'boolean' }).default(false),
    submittedAt: integer('submitted_at', { mode: 'timestamp' }),

    // Form answers (JSON)
    answers: text('answers', { mode: 'json' }).$type<Record<string, any>>(),

    // Email sent tracking
    emailSentAt: integer('email_sent_at', { mode: 'timestamp' }),

    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
}, (t) => ({
    appointmentUnique: uniqueIndex('post_checkins_appointment_unique').on(t.appointmentId),
    patientIndex: index('post_checkins_patient_idx').on(t.patientId, t.patientUserId),
    patientOwnerForeignKey: foreignKey({
        name: 'post_checkins_patient_owner_fk',
        columns: [t.patientId, t.patientUserId],
        foreignColumns: [patients.id, patients.userId],
    }).onDelete('cascade'),
    appointmentOwnerForeignKey: foreignKey({
        name: 'post_checkins_appointment_owner_fk',
        columns: [t.appointmentId, t.patientUserId],
        foreignColumns: [timelineEvents.id, timelineEvents.userId],
    }).onDelete('cascade'),
}));

// Diabetes Records Table — Dynamic database storage for Diabetes metrics
export const diabetesRecords = sqliteTable('diabetes_records', {
    id: text('id').primaryKey().$defaultFn(() => uuidv4()),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),
    hba1c: text('hba1c').notNull(), // e.g. "6.8"
    fastingGlucose: text('fasting_glucose'), // e.g. "115" mg/dL
    postPrandialGlucose: text('post_prandial_glucose'), // e.g. "160" mg/dL
    insulinDosage: text('insulin_dosage'), // e.g. "18 Units Basal"
    glycemicVariability: text('glycemic_variability'), // e.g. "Moderate"
    retinopathyStatus: text('retinopathy_status').default('Clear'), // 'Clear' | 'Mild' | 'Severe'
    nephropathyStatus: text('nephropathy_status').default('Normal'), // 'Normal' | 'Microalbuminuria' | 'Stage 2'
    neuropathyStatus: text('neuropathy_status').default('None'), // 'None' | 'Mild' | 'Symptomatic'
    notes: text('notes'),
    testDate: text('test_date').notNull(), // YYYY-MM-DD
    recordedAt: integer('recorded_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// ABDM-ready persistence foundation. These tables are additive and are not
// used by the existing application flows yet. FHIR exchange/API integration
// will be added in a later phase.
export const abdmIdentifiers = sqliteTable('abdm_identifiers', {
    id: text('id').primaryKey(),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    identifierSystem: text('identifier_system').notNull(),
    identifierType: text('identifier_type').notNull(),
    identifierValueEncrypted: text('identifier_value_encrypted').notNull(),
    identifierValueHash: text('identifier_value_hash').notNull(),
    status: text('status').notNull().default('active'),
    isPrimary: integer('is_primary', { mode: 'boolean' }).notNull().default(false),
    validFrom: integer('valid_from', { mode: 'timestamp' }),
    validTo: integer('valid_to', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    systemHashUnique: uniqueIndex('abdm_identifiers_system_hash_unique').on(t.identifierSystem, t.identifierValueHash),
    patientIndex: index('abdm_identifiers_patient_idx').on(t.patientId),
    statusIndex: index('abdm_identifiers_status_idx').on(t.status),
}));

export const abdmResourceMetadata = sqliteTable('abdm_resource_metadata', {
    id: text('id').primaryKey(),
    patientId: text('patient_id').references(() => patients.id, { onDelete: 'set null' }),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    profileUrl: text('profile_url').notNull(),
    profileVersion: text('profile_version'),
    fhirVersion: text('fhir_version').notNull().default('4.0.1'),
    sourceTable: text('source_table'),
    sourceRecordId: text('source_record_id'),
    resourceStatus: text('resource_status').notNull().default('active'),
    resourceVersion: integer('resource_version').notNull().default(1),
    payloadHash: text('payload_hash'),
    lastUpdated: integer('last_updated', { mode: 'timestamp' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    resourceUnique: uniqueIndex('abdm_resource_metadata_resource_unique').on(t.resourceType, t.resourceId),
    patientIndex: index('abdm_resource_metadata_patient_idx').on(t.patientId),
    typeIndex: index('abdm_resource_metadata_type_idx').on(t.resourceType),
    sourceIndex: index('abdm_resource_metadata_source_idx').on(t.sourceTable, t.sourceRecordId),
}));

export const abdmConsentRecords = sqliteTable('abdm_consent_records', {
    id: text('id').primaryKey(),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    consentHandle: text('consent_handle').unique(),
    consentArtifactId: text('consent_artifact_id'),
    purpose: text('purpose').notNull(),
    dataCategories: text('data_categories', { mode: 'json' }).notNull().default('[]'),
    dateFrom: integer('date_from', { mode: 'timestamp' }),
    dateTo: integer('date_to', { mode: 'timestamp' }),
    requestedAt: integer('requested_at', { mode: 'timestamp' }).notNull(),
    grantedAt: integer('granted_at', { mode: 'timestamp' }),
    expiresAt: integer('expires_at', { mode: 'timestamp' }),
    revokedAt: integer('revoked_at', { mode: 'timestamp' }),
    status: text('status').notNull().default('requested'),
    requesterType: text('requester_type').notNull(),
    requesterId: text('requester_id'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    patientStatusIndex: index('abdm_consent_patient_status_idx').on(t.patientId, t.status),
    expiryIndex: index('abdm_consent_expiry_idx').on(t.expiresAt),
}));

export const abdmAuditEvents = sqliteTable('abdm_audit_events', {
    id: text('id').primaryKey(),
    // Audit identifiers remain as historical references after account deletion.
    patientId: text('patient_id'),
    actorUserId: text('actor_user_id'),
    actorType: text('actor_type').notNull(),
    action: text('action').notNull(),
    purpose: text('purpose'),
    resourceType: text('resource_type'),
    resourceId: text('resource_id'),
    consentId: text('consent_id'),
    requestId: text('request_id'),
    sourceIp: text('source_ip'),
    userAgent: text('user_agent'),
    outcome: text('outcome').notNull().default('success'),
    metadataJson: text('metadata_json', { mode: 'json' }),
    previousEventHash: text('previous_event_hash'),
    eventHash: text('event_hash'),
    eventAt: integer('event_at', { mode: 'timestamp' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    patientTimeIndex: index('abdm_audit_patient_time_idx').on(t.patientId, t.eventAt),
    actorTimeIndex: index('abdm_audit_actor_time_idx').on(t.actorUserId, t.eventAt),
    requestIndex: index('abdm_audit_request_idx').on(t.requestId),
}));

export const abdmDocuments = sqliteTable('abdm_documents', {
    id: text('id').primaryKey(),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    resourceMetadataId: text('resource_metadata_id').references(() => abdmResourceMetadata.id, { onDelete: 'set null' }),
    documentType: text('document_type').notNull(),
    mimeType: text('mime_type').notNull(),
    storageUri: text('storage_uri').notNull(),
    contentHash: text('content_hash').notNull().unique(),
    sizeBytes: integer('size_bytes'),
    securityLabel: text('security_label'),
    status: text('status').notNull().default('current'),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    patientIndex: index('abdm_documents_patient_idx').on(t.patientId),
    resourceIndex: index('abdm_documents_resource_idx').on(t.resourceMetadataId),
}));

export const abdmTerminologyMappings = sqliteTable('abdm_terminology_mappings', {
    id: text('id').primaryKey(),
    sourceSystem: text('source_system').notNull(),
    sourceCode: text('source_code').notNull(),
    targetSystem: text('target_system').notNull(),
    targetCode: text('target_code').notNull(),
    targetDisplay: text('target_display'),
    terminologyVersion: text('terminology_version'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    mappingUnique: uniqueIndex('abdm_terminology_mapping_unique').on(t.sourceSystem, t.sourceCode, t.targetSystem, t.targetCode, t.terminologyVersion),
    sourceIndex: index('abdm_terminology_source_idx').on(t.sourceSystem, t.sourceCode),
    targetIndex: index('abdm_terminology_target_idx').on(t.targetSystem, t.targetCode),
}));

export const abdmExchangeTransactions = sqliteTable('abdm_exchange_transactions', {
    id: text('id').primaryKey(),
    patientId: text('patient_id').references(() => patients.id, { onDelete: 'set null' }),
    consentId: text('consent_id').references(() => abdmConsentRecords.id, { onDelete: 'set null' }),
    direction: text('direction').notNull(),
    transactionType: text('transaction_type').notNull(),
    requestId: text('request_id').unique(),
    bundleId: text('bundle_id'),
    status: text('status').notNull().default('queued'),
    payloadHash: text('payload_hash'),
    responseCode: text('response_code'),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    retryCount: integer('retry_count').notNull().default(0),
    requestedAt: integer('requested_at', { mode: 'timestamp' }).notNull(),
    completedAt: integer('completed_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    patientStatusIndex: index('abdm_exchange_patient_status_idx').on(t.patientId, t.status),
    bundleIndex: index('abdm_exchange_bundle_idx').on(t.bundleId),
    createdIndex: index('abdm_exchange_created_idx').on(t.createdAt),
}));

export const abdmOrganizations = sqliteTable('abdm_organizations', {
    id: text('id').primaryKey(),
    organizationType: text('organization_type').notNull(),
    name: text('name').notNull(),
    hfrIdEncrypted: text('hfr_id_encrypted'),
    hfrIdHash: text('hfr_id_hash').unique(),
    registrationNumber: text('registration_number'),
    registrationAuthority: text('registration_authority'),
    addressJson: text('address_json', { mode: 'json' }),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    typeIndex: index('abdm_organizations_type_idx').on(t.organizationType),
    registrationIndex: index('abdm_organizations_registration_idx').on(t.registrationNumber),
}));

export const abdmPractitioners = sqliteTable('abdm_practitioners', {
    id: text('id').primaryKey(),
    doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }).unique(),
    name: text('name').notNull(),
    hprIdEncrypted: text('hpr_id_encrypted'),
    hprIdHash: text('hpr_id_hash').unique(),
    professionalRegistrationNumber: text('professional_registration_number'),
    professionalRegistrationAuthority: text('professional_registration_authority'),
    qualification: text('qualification'),
    specialization: text('specialization'),
    verificationStatus: text('verification_status').notNull().default('unverified'),
    verifiedAt: integer('verified_at', { mode: 'timestamp' }),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    registrationIndex: index('abdm_practitioners_registration_idx').on(t.professionalRegistrationNumber),
    statusIndex: index('abdm_practitioners_status_idx').on(t.verificationStatus),
}));

export const abdmPractitionerRoles = sqliteTable('abdm_practitioner_roles', {
    id: text('id').primaryKey(),
    practitionerId: text('practitioner_id').notNull().references(() => abdmPractitioners.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id').notNull().references(() => abdmOrganizations.id, { onDelete: 'cascade' }),
    roleCode: text('role_code').notNull(),
    roleDisplay: text('role_display'),
    periodStart: integer('period_start', { mode: 'timestamp' }),
    periodEnd: integer('period_end', { mode: 'timestamp' }),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    roleUnique: uniqueIndex('abdm_practitioner_roles_unique').on(t.practitionerId, t.organizationId, t.roleCode),
    practitionerIndex: index('abdm_practitioner_roles_practitioner_idx').on(t.practitionerId),
    organizationIndex: index('abdm_practitioner_roles_organization_idx').on(t.organizationId),
}));

export const abdmEncounters = sqliteTable('abdm_encounters', {
    id: text('id').primaryKey(),
    patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
    practitionerId: text('practitioner_id').references(() => abdmPractitioners.id, { onDelete: 'set null' }),
    organizationId: text('organization_id').references(() => abdmOrganizations.id, { onDelete: 'set null' }),
    sourceTable: text('source_table'),
    sourceRecordId: text('source_record_id'),
    encounterClass: text('encounter_class').notNull(),
    status: text('status').notNull().default('planned'),
    periodStart: integer('period_start', { mode: 'timestamp' }),
    periodEnd: integer('period_end', { mode: 'timestamp' }),
    reasonCodeSystem: text('reason_code_system'),
    reasonCode: text('reason_code'),
    reasonDisplay: text('reason_display'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    sourceUnique: uniqueIndex('abdm_encounters_source_unique').on(t.sourceTable, t.sourceRecordId),
    patientTimeIndex: index('abdm_encounters_patient_time_idx').on(t.patientId, t.periodStart),
    statusIndex: index('abdm_encounters_status_idx').on(t.status),
}));

export const abdmClinicalResources = sqliteTable('abdm_clinical_resources', {
    id: text('id').primaryKey(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    patientId: text('patient_id').references(() => patients.id, { onDelete: 'set null' }),
    encounterId: text('encounter_id').references(() => abdmEncounters.id, { onDelete: 'set null' }),
    practitionerId: text('practitioner_id').references(() => abdmPractitioners.id, { onDelete: 'set null' }),
    organizationId: text('organization_id').references(() => abdmOrganizations.id, { onDelete: 'set null' }),
    resourceMetadataId: text('resource_metadata_id').references(() => abdmResourceMetadata.id, { onDelete: 'set null' }),
    profileUrl: text('profile_url').notNull(),
    fhirVersion: text('fhir_version').notNull().default('4.0.1'),
    resourceVersion: integer('resource_version').notNull().default(1),
    resourceStatus: text('resource_status').notNull().default('active'),
    sourceTable: text('source_table'),
    sourceRecordId: text('source_record_id'),
    // Ciphertext is protected with a patient-specific key when patient-linked.
    payloadJson: text('payload_json').notNull(),
    payloadHash: text('payload_hash').notNull(),
    effectiveAt: integer('effective_at', { mode: 'timestamp' }),
    lastUpdated: integer('last_updated', { mode: 'timestamp' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    resourceVersionUnique: uniqueIndex('abdm_clinical_resources_resource_unique').on(t.resourceType, t.resourceId, t.resourceVersion),
    patientIndex: index('abdm_clinical_resources_patient_idx').on(t.patientId, t.resourceType),
    sourceIndex: index('abdm_clinical_resources_source_idx').on(t.sourceTable, t.sourceRecordId),
    hashIndex: index('abdm_clinical_resources_hash_idx').on(t.payloadHash),
}));

export const abdmConsentArtifacts = sqliteTable('abdm_consent_artifacts', {
    id: text('id').primaryKey(),
    consentRecordId: text('consent_record_id').notNull().references(() => abdmConsentRecords.id, { onDelete: 'cascade' }),
    artifactType: text('artifact_type').notNull(),
    artifactVersion: integer('artifact_version').notNull().default(1),
    artifactJson: text('artifact_json', { mode: 'json' }).notNull(),
    artifactHash: text('artifact_hash').notNull().unique(),
    requesterType: text('requester_type').notNull(),
    requesterId: text('requester_id'),
    receiverType: text('receiver_type').notNull(),
    receiverId: text('receiver_id'),
    issuedAt: integer('issued_at', { mode: 'timestamp' }).notNull(),
    validFrom: integer('valid_from', { mode: 'timestamp' }),
    validTo: integer('valid_to', { mode: 'timestamp' }),
    revokedAt: integer('revoked_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    consentVersionUnique: uniqueIndex('abdm_consent_artifacts_consent_unique').on(t.consentRecordId, t.artifactVersion),
    consentIndex: index('abdm_consent_artifacts_consent_idx').on(t.consentRecordId),
    receiverIndex: index('abdm_consent_artifacts_receiver_idx').on(t.receiverType, t.receiverId),
}));

export const abdmIdentifierVerifications = sqliteTable('abdm_identifier_verifications', {
    id: text('id').primaryKey(),
    identifierId: text('identifier_id').notNull().references(() => abdmIdentifiers.id, { onDelete: 'cascade' }),
    verificationStatus: text('verification_status').notNull(),
    verificationMethod: text('verification_method'),
    verificationReference: text('verification_reference'),
    verifiedBy: text('verified_by'),
    verifiedAt: integer('verified_at', { mode: 'timestamp' }),
    validFrom: integer('valid_from', { mode: 'timestamp' }),
    validTo: integer('valid_to', { mode: 'timestamp' }),
    supersedesId: text('supersedes_id'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    identifierIndex: index('abdm_identifier_verifications_identifier_idx').on(t.identifierId, t.createdAt),
    statusIndex: index('abdm_identifier_verifications_status_idx').on(t.verificationStatus),
    supersedesForeignKey: foreignKey({
        name: 'abdm_identifier_verifications_supersedes_fk',
        columns: [t.supersedesId],
        foreignColumns: [t.id],
    }).onDelete('set null'),
}));

export const abdmDocumentVersions = sqliteTable('abdm_document_versions', {
    id: text('id').primaryKey(),
    documentId: text('document_id').notNull().references(() => abdmDocuments.id, { onDelete: 'cascade' }),
    documentVersion: integer('document_version').notNull(),
    storageUri: text('storage_uri').notNull(),
    contentHash: text('content_hash').notNull().unique(),
    sizeBytes: integer('size_bytes'),
    mimeType: text('mime_type').notNull(),
    status: text('status').notNull().default('current'),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    documentVersionUnique: uniqueIndex('abdm_document_versions_document_unique').on(t.documentId, t.documentVersion),
    documentIndex: index('abdm_document_versions_document_idx').on(t.documentId, t.documentVersion),
}));

export const fhirResourceRecords = sqliteTable('fhir_resource_records', {
    id: text('id').primaryKey(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    fhirVersion: text('fhir_version').notNull().default('4.0.1'),
    profileUrl: text('profile_url'),
    versionId: text('version_id').notNull().default('1'),
    resourceStatus: text('resource_status').notNull().default('active'),
    sourceTable: text('source_table'),
    sourceRecordId: text('source_record_id'),
    patientId: text('patient_id').references(() => patients.id, { onDelete: 'set null' }),
    // FHIR-facing representation; patient-linked payloads use a patient key.
    payloadJson: text('payload_json').notNull(),
    payloadHash: text('payload_hash').notNull(),
    lastUpdated: integer('last_updated', { mode: 'timestamp' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    resourceUnique: uniqueIndex('fhir_resource_records_resource_unique').on(t.resourceType, t.resourceId, t.versionId),
    patientIndex: index('fhir_resource_records_patient_idx').on(t.patientId, t.resourceType),
    sourceIndex: index('fhir_resource_records_source_idx').on(t.sourceTable, t.sourceRecordId),
    hashIndex: index('fhir_resource_records_hash_idx').on(t.payloadHash),
}));

export const fhirResourceHistory = sqliteTable('fhir_resource_history', {
    id: text('id').primaryKey(),
    resourceRecordId: text('resource_record_id').notNull().references(() => fhirResourceRecords.id, { onDelete: 'cascade' }),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    versionId: text('version_id').notNull(),
    payloadJson: text('payload_json').notNull(),
    payloadHash: text('payload_hash').notNull(),
    changedBy: text('changed_by'),
    changeReason: text('change_reason'),
    changedAt: integer('changed_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    resourceVersionUnique: uniqueIndex('fhir_resource_history_resource_unique').on(t.resourceType, t.resourceId, t.versionId),
    resourceIndex: index('fhir_resource_history_resource_idx').on(t.resourceType, t.resourceId, t.changedAt),
}));

export const fhirReferenceLinks = sqliteTable('fhir_reference_links', {
    id: text('id').primaryKey(),
    sourceResourceId: text('source_resource_id').notNull().references(() => fhirResourceRecords.id, { onDelete: 'cascade' }),
    referencePath: text('reference_path').notNull(),
    targetResourceId: text('target_resource_id').references(() => fhirResourceRecords.id, { onDelete: 'set null' }),
    referenceText: text('reference_text').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (t) => ({
    linkUnique: uniqueIndex('fhir_reference_links_unique').on(t.sourceResourceId, t.referencePath, t.referenceText),
    sourceIndex: index('fhir_reference_links_source_idx').on(t.sourceResourceId),
    targetIndex: index('fhir_reference_links_target_idx').on(t.targetResourceId),
}));

export const interoperabilitySettings = sqliteTable('interoperability_settings', {
    id: text('id').primaryKey(),
    activeStandard: text('active_standard').notNull().default('internal'),
    updatedBy: text('updated_by'),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

