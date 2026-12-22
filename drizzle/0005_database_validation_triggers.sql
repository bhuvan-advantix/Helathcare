-- Database hardening: reject invalid controlled values without rebuilding tables.
-- Existing rows are not modified.

CREATE TRIGGER IF NOT EXISTS users_role_validate_insert
BEFORE INSERT ON users
WHEN NEW.role NOT IN ('pending', 'patient', 'doctor', 'admin')
BEGIN
  SELECT RAISE(ABORT, 'Invalid users.role');
END;

CREATE TRIGGER IF NOT EXISTS users_role_validate_update
BEFORE UPDATE OF role ON users
WHEN NEW.role NOT IN ('pending', 'patient', 'doctor', 'admin')
BEGIN
  SELECT RAISE(ABORT, 'Invalid users.role');
END;

CREATE TRIGGER IF NOT EXISTS doctors_approval_status_validate_insert
BEFORE INSERT ON doctors
WHEN NEW.approval_status IS NOT NULL
 AND NEW.approval_status NOT IN ('pending', 'approved', 'rejected')
BEGIN
  SELECT RAISE(ABORT, 'Invalid doctors.approval_status');
END;

CREATE TRIGGER IF NOT EXISTS doctors_approval_status_validate_update
BEFORE UPDATE OF approval_status ON doctors
WHEN NEW.approval_status IS NOT NULL
 AND NEW.approval_status NOT IN ('pending', 'approved', 'rejected')
BEGIN
  SELECT RAISE(ABORT, 'Invalid doctors.approval_status');
END;

CREATE TRIGGER IF NOT EXISTS support_tickets_status_validate_insert
BEFORE INSERT ON support_tickets
WHEN NEW.status NOT IN ('open', 'in_progress', 'resolved', 'closed')
 OR (NEW.priority IS NOT NULL AND NEW.priority NOT IN ('low', 'medium', 'high', 'urgent'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid support ticket status or priority');
END;

CREATE TRIGGER IF NOT EXISTS support_tickets_status_validate_update
BEFORE UPDATE OF status, priority ON support_tickets
WHEN NEW.status NOT IN ('open', 'in_progress', 'resolved', 'closed')
 OR (NEW.priority IS NOT NULL AND NEW.priority NOT IN ('low', 'medium', 'high', 'urgent'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid support ticket status or priority');
END;

CREATE TRIGGER IF NOT EXISTS timeline_events_validate_insert
BEFORE INSERT ON timeline_events
WHEN NEW.event_type NOT IN ('appointment', 'test', 'medication', 'general', 'surgery', 'shift_start')
 OR (NEW.status IS NOT NULL AND NEW.status NOT IN ('pending', 'completed', 'cancelled'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid timeline event type or status');
END;

CREATE TRIGGER IF NOT EXISTS timeline_events_validate_update
BEFORE UPDATE OF event_type, status ON timeline_events
WHEN NEW.event_type NOT IN ('appointment', 'test', 'medication', 'general', 'surgery', 'shift_start')
 OR (NEW.status IS NOT NULL AND NEW.status NOT IN ('pending', 'completed', 'cancelled'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid timeline event type or status');
END;

CREATE TRIGGER IF NOT EXISTS medications_status_validate_insert
BEFORE INSERT ON medications
WHEN NEW.status IS NOT NULL AND NEW.status NOT IN ('Active', 'Stopped', 'Hidden')
BEGIN
  SELECT RAISE(ABORT, 'Invalid medications.status');
END;

CREATE TRIGGER IF NOT EXISTS medications_status_validate_update
BEFORE UPDATE OF status ON medications
WHEN NEW.status IS NOT NULL AND NEW.status NOT IN ('Active', 'Stopped', 'Hidden')
BEGIN
  SELECT RAISE(ABORT, 'Invalid medications.status');
END;

CREATE TRIGGER IF NOT EXISTS patient_allergies_status_validate_insert
BEFORE INSERT ON patient_allergies
WHEN NEW.status IS NOT NULL AND NEW.status NOT IN ('active', 'stopped', 'hidden')
BEGIN
  SELECT RAISE(ABORT, 'Invalid patient_allergies.status');
END;

CREATE TRIGGER IF NOT EXISTS patient_allergies_status_validate_update
BEFORE UPDATE OF status ON patient_allergies
WHEN NEW.status IS NOT NULL AND NEW.status NOT IN ('active', 'stopped', 'hidden')
BEGIN
  SELECT RAISE(ABORT, 'Invalid patient_allergies.status');
END;

CREATE TRIGGER IF NOT EXISTS patient_conditions_status_validate_insert
BEFORE INSERT ON patient_conditions
WHEN NEW.status IS NOT NULL AND NEW.status NOT IN ('active', 'stopped', 'hidden')
BEGIN
  SELECT RAISE(ABORT, 'Invalid patient_conditions.status');
END;

CREATE TRIGGER IF NOT EXISTS patient_conditions_status_validate_update
BEFORE UPDATE OF status ON patient_conditions
WHEN NEW.status IS NOT NULL AND NEW.status NOT IN ('active', 'stopped', 'hidden')
BEGIN
  SELECT RAISE(ABORT, 'Invalid patient_conditions.status');
END;

CREATE TRIGGER IF NOT EXISTS patient_diagnostics_condition_status_validate_insert
BEFORE INSERT ON patient_diagnostics
WHEN NEW.condition_status IS NOT NULL
 AND NEW.condition_status NOT IN ('source_transcribed', 'improving', 'stable', 'worsening')
BEGIN
  SELECT RAISE(ABORT, 'Invalid patient_diagnostics.condition_status');
END;

CREATE TRIGGER IF NOT EXISTS patient_diagnostics_condition_status_validate_update
BEFORE UPDATE OF condition_status ON patient_diagnostics
WHEN NEW.condition_status IS NOT NULL
 AND NEW.condition_status NOT IN ('source_transcribed', 'improving', 'stable', 'worsening')
BEGIN
  SELECT RAISE(ABORT, 'Invalid patient_diagnostics.condition_status');
END;

CREATE TRIGGER IF NOT EXISTS health_parameters_status_validate_insert
BEFORE INSERT ON health_parameters
WHEN NEW.status IS NOT NULL AND NEW.status NOT IN ('normal', 'high', 'low', 'review')
BEGIN
  SELECT RAISE(ABORT, 'Invalid health_parameters.status');
END;

CREATE TRIGGER IF NOT EXISTS health_parameters_status_validate_update
BEFORE UPDATE OF status ON health_parameters
WHEN NEW.status IS NOT NULL AND NEW.status NOT IN ('normal', 'high', 'low', 'review')
BEGIN
  SELECT RAISE(ABORT, 'Invalid health_parameters.status');
END;

CREATE TRIGGER IF NOT EXISTS interoperability_settings_standard_validate_insert
BEFORE INSERT ON interoperability_settings
WHEN NEW.active_standard NOT IN ('internal', 'abdm', 'fhir')
BEGIN
  SELECT RAISE(ABORT, 'Invalid interoperability_settings.active_standard');
END;

CREATE TRIGGER IF NOT EXISTS interoperability_settings_standard_validate_update
BEFORE UPDATE OF active_standard ON interoperability_settings
WHEN NEW.active_standard NOT IN ('internal', 'abdm', 'fhir')
BEGIN
  SELECT RAISE(ABORT, 'Invalid interoperability_settings.active_standard');
END;
