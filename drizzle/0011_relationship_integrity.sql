-- Add database-enforced ownership and appointment relationships to check-ins.
-- This migration preserves existing rows and fails atomically if a conflicting
-- row has appeared since the read-only preflight.
BEGIN IMMEDIATE;

CREATE UNIQUE INDEX IF NOT EXISTS patients_id_user_id_unique
  ON patients(id, user_id);
CREATE UNIQUE INDEX IF NOT EXISTS timeline_events_id_user_id_unique
  ON timeline_events(id, user_id);

CREATE TABLE pre_checkins_new (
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
  FOREIGN KEY(patient_id, patient_user_id)
    REFERENCES patients(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY(appointment_id, patient_user_id)
    REFERENCES timeline_events(id, user_id) ON DELETE CASCADE
);

INSERT INTO pre_checkins_new (
  id, appointment_id, patient_id, patient_user_id, token,
  token_expires_at, is_submitted, submitted_at, answers, created_at
)
SELECT
  id, appointment_id, patient_id, patient_user_id, token,
  token_expires_at, is_submitted, submitted_at, answers, created_at
FROM pre_checkins;

CREATE TABLE post_checkins_new (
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
  FOREIGN KEY(patient_id, patient_user_id)
    REFERENCES patients(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY(appointment_id, patient_user_id)
    REFERENCES timeline_events(id, user_id) ON DELETE CASCADE
);

INSERT INTO post_checkins_new (
  id, appointment_id, patient_id, patient_user_id, token,
  token_expires_at, is_submitted, submitted_at, answers, email_sent_at, created_at
)
SELECT
  id, appointment_id, patient_id, patient_user_id, token,
  token_expires_at, is_submitted, submitted_at, answers, email_sent_at, created_at
FROM post_checkins;

DROP TABLE pre_checkins;
ALTER TABLE pre_checkins_new RENAME TO pre_checkins;
DROP TABLE post_checkins;
ALTER TABLE post_checkins_new RENAME TO post_checkins;

CREATE INDEX IF NOT EXISTS pre_checkins_patient_idx
  ON pre_checkins(patient_id, patient_user_id);
CREATE INDEX IF NOT EXISTS post_checkins_patient_idx
  ON post_checkins(patient_id, patient_user_id);

CREATE INDEX IF NOT EXISTS accounts_user_id_idx ON accounts(userId);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(userId);
CREATE INDEX IF NOT EXISTS medications_patient_status_idx ON medications(patient_id, status);
CREATE INDEX IF NOT EXISTS lab_reports_patient_uploaded_idx ON lab_reports(patient_id, uploaded_at);
CREATE INDEX IF NOT EXISTS health_parameters_patient_test_date_idx ON health_parameters(patient_id, test_date);
CREATE INDEX IF NOT EXISTS timeline_events_user_date_idx ON timeline_events(user_id, event_date);
CREATE INDEX IF NOT EXISTS doctor_private_notes_patient_idx ON doctor_private_notes(patient_id, created_at);
CREATE INDEX IF NOT EXISTS patient_allergies_patient_status_idx ON patient_allergies(patient_id, status);
CREATE INDEX IF NOT EXISTS patient_conditions_patient_status_idx ON patient_conditions(patient_id, status);
CREATE INDEX IF NOT EXISTS patient_vitals_patient_recorded_idx ON patient_vitals(patient_id, recorded_at);
CREATE INDEX IF NOT EXISTS lab_orders_patient_ordered_idx ON lab_orders(patient_id, ordered_at);
CREATE INDEX IF NOT EXISTS prescriptions_patient_prescribed_idx ON prescriptions(patient_id, prescribed_at);

COMMIT;
