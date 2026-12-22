-- Database hardening: validate date formats and timestamp relationships.
-- Existing rows are not modified.

CREATE TRIGGER IF NOT EXISTS patients_dob_validate_insert
BEFORE INSERT ON patients
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> ''
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid or future patients.dob');
END;

CREATE TRIGGER IF NOT EXISTS patients_dob_validate_update
BEFORE UPDATE OF dob ON patients
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> ''
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid or future patients.dob');
END;

CREATE TRIGGER IF NOT EXISTS doctors_dob_validate_insert
BEFORE INSERT ON doctors
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> ''
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid or future doctors.dob');
END;

CREATE TRIGGER IF NOT EXISTS doctors_dob_validate_update
BEFORE UPDATE OF dob ON doctors
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> ''
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid or future doctors.dob');
END;

CREATE TRIGGER IF NOT EXISTS lab_reports_report_date_validate_insert
BEFORE INSERT ON lab_reports
WHEN NEW.report_date IS NOT NULL AND trim(NEW.report_date) <> ''
 AND julianday(NEW.report_date) IS NULL
BEGIN
  SELECT RAISE(ABORT, 'Invalid lab_reports.report_date');
END;

CREATE TRIGGER IF NOT EXISTS lab_reports_report_date_validate_update
BEFORE UPDATE OF report_date ON lab_reports
WHEN NEW.report_date IS NOT NULL AND trim(NEW.report_date) <> ''
 AND julianday(NEW.report_date) IS NULL
BEGIN
  SELECT RAISE(ABORT, 'Invalid lab_reports.report_date');
END;

CREATE TRIGGER IF NOT EXISTS support_tickets_timestamp_order_insert
BEFORE INSERT ON support_tickets
WHEN NEW.created_at IS NOT NULL AND NEW.updated_at IS NOT NULL
 AND NEW.updated_at < NEW.created_at
BEGIN
  SELECT RAISE(ABORT, 'support_tickets.updated_at precedes created_at');
END;

CREATE TRIGGER IF NOT EXISTS support_tickets_timestamp_order_update
BEFORE UPDATE OF created_at, updated_at ON support_tickets
WHEN NEW.created_at IS NOT NULL AND NEW.updated_at IS NOT NULL
 AND NEW.updated_at < NEW.created_at
BEGIN
  SELECT RAISE(ABORT, 'support_tickets.updated_at precedes created_at');
END;

CREATE TRIGGER IF NOT EXISTS doctor_private_notes_timestamp_order_insert
BEFORE INSERT ON doctor_private_notes
WHEN NEW.created_at IS NOT NULL AND NEW.updated_at IS NOT NULL
 AND NEW.updated_at < NEW.created_at
BEGIN
  SELECT RAISE(ABORT, 'doctor_private_notes.updated_at precedes created_at');
END;

CREATE TRIGGER IF NOT EXISTS doctor_private_notes_timestamp_order_update
BEFORE UPDATE OF created_at, updated_at ON doctor_private_notes
WHEN NEW.created_at IS NOT NULL AND NEW.updated_at IS NOT NULL
 AND NEW.updated_at < NEW.created_at
BEGIN
  SELECT RAISE(ABORT, 'doctor_private_notes.updated_at precedes created_at');
END;

CREATE TRIGGER IF NOT EXISTS patient_diagnostics_timestamp_order_insert
BEFORE INSERT ON patient_diagnostics
WHEN NEW.created_at IS NOT NULL AND NEW.updated_at IS NOT NULL
 AND NEW.updated_at < NEW.created_at
BEGIN
  SELECT RAISE(ABORT, 'patient_diagnostics.updated_at precedes created_at');
END;

CREATE TRIGGER IF NOT EXISTS patient_diagnostics_timestamp_order_update
BEFORE UPDATE OF created_at, updated_at ON patient_diagnostics
WHEN NEW.created_at IS NOT NULL AND NEW.updated_at IS NOT NULL
 AND NEW.updated_at < NEW.created_at
BEGIN
  SELECT RAISE(ABORT, 'patient_diagnostics.updated_at precedes created_at');
END;

CREATE TRIGGER IF NOT EXISTS abdm_identifiers_period_validate_insert
BEFORE INSERT ON abdm_identifiers
WHEN NEW.valid_from IS NOT NULL AND NEW.valid_to IS NOT NULL
 AND NEW.valid_to < NEW.valid_from
BEGIN
  SELECT RAISE(ABORT, 'abdm_identifiers.valid_to precedes valid_from');
END;

CREATE TRIGGER IF NOT EXISTS abdm_identifiers_period_validate_update
BEFORE UPDATE OF valid_from, valid_to ON abdm_identifiers
WHEN NEW.valid_from IS NOT NULL AND NEW.valid_to IS NOT NULL
 AND NEW.valid_to < NEW.valid_from
BEGIN
  SELECT RAISE(ABORT, 'abdm_identifiers.valid_to precedes valid_from');
END;

CREATE TRIGGER IF NOT EXISTS abdm_consent_records_period_validate_insert
BEFORE INSERT ON abdm_consent_records
WHEN (NEW.date_from IS NOT NULL AND NEW.date_to IS NOT NULL AND NEW.date_to < NEW.date_from)
 OR (NEW.granted_at IS NOT NULL AND NEW.expires_at IS NOT NULL AND NEW.expires_at < NEW.granted_at)
 OR (NEW.granted_at IS NOT NULL AND NEW.revoked_at IS NOT NULL AND NEW.revoked_at < NEW.granted_at)
BEGIN
  SELECT RAISE(ABORT, 'Invalid abdm_consent_records date range');
END;

CREATE TRIGGER IF NOT EXISTS abdm_consent_records_period_validate_update
BEFORE UPDATE OF date_from, date_to, granted_at, expires_at, revoked_at ON abdm_consent_records
WHEN (NEW.date_from IS NOT NULL AND NEW.date_to IS NOT NULL AND NEW.date_to < NEW.date_from)
 OR (NEW.granted_at IS NOT NULL AND NEW.expires_at IS NOT NULL AND NEW.expires_at < NEW.granted_at)
 OR (NEW.granted_at IS NOT NULL AND NEW.revoked_at IS NOT NULL AND NEW.revoked_at < NEW.granted_at)
BEGIN
  SELECT RAISE(ABORT, 'Invalid abdm_consent_records date range');
END;

CREATE TRIGGER IF NOT EXISTS abdm_practitioner_roles_period_validate_insert
BEFORE INSERT ON abdm_practitioner_roles
WHEN NEW.period_start IS NOT NULL AND NEW.period_end IS NOT NULL
 AND NEW.period_end < NEW.period_start
BEGIN
  SELECT RAISE(ABORT, 'abdm_practitioner_roles.period_end precedes period_start');
END;

CREATE TRIGGER IF NOT EXISTS abdm_practitioner_roles_period_validate_update
BEFORE UPDATE OF period_start, period_end ON abdm_practitioner_roles
WHEN NEW.period_start IS NOT NULL AND NEW.period_end IS NOT NULL
 AND NEW.period_end < NEW.period_start
BEGIN
  SELECT RAISE(ABORT, 'abdm_practitioner_roles.period_end precedes period_start');
END;

CREATE TRIGGER IF NOT EXISTS abdm_encounters_period_validate_insert
BEFORE INSERT ON abdm_encounters
WHEN NEW.period_start IS NOT NULL AND NEW.period_end IS NOT NULL
 AND NEW.period_end < NEW.period_start
BEGIN
  SELECT RAISE(ABORT, 'abdm_encounters.period_end precedes period_start');
END;

CREATE TRIGGER IF NOT EXISTS abdm_encounters_period_validate_update
BEFORE UPDATE OF period_start, period_end ON abdm_encounters
WHEN NEW.period_start IS NOT NULL AND NEW.period_end IS NOT NULL
 AND NEW.period_end < NEW.period_start
BEGIN
  SELECT RAISE(ABORT, 'abdm_encounters.period_end precedes period_start');
END;
