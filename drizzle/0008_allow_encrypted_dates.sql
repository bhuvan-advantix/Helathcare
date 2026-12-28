-- Keep validating plaintext dates while allowing the application to store
-- authenticated encrypted values in date-bearing columns.
DROP TRIGGER IF EXISTS patients_dob_validate_insert;
CREATE TRIGGER patients_dob_validate_insert
BEFORE INSERT ON patients
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> '' AND NEW.dob NOT LIKE 'enc:v1:%'
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid or future patients.dob');
END;

DROP TRIGGER IF EXISTS patients_dob_validate_update;
CREATE TRIGGER patients_dob_validate_update
BEFORE UPDATE OF dob ON patients
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> '' AND NEW.dob NOT LIKE 'enc:v1:%'
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid or future patients.dob');
END;

DROP TRIGGER IF EXISTS doctors_dob_validate_insert;
CREATE TRIGGER doctors_dob_validate_insert
BEFORE INSERT ON doctors
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> '' AND NEW.dob NOT LIKE 'enc:v1:%'
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid or future doctors.dob');
END;

DROP TRIGGER IF EXISTS doctors_dob_validate_update;
CREATE TRIGGER doctors_dob_validate_update
BEFORE UPDATE OF dob ON doctors
WHEN NEW.dob IS NOT NULL AND trim(NEW.dob) <> '' AND NEW.dob NOT LIKE 'enc:v1:%'
 AND (julianday(NEW.dob) IS NULL OR julianday(NEW.dob) > julianday('now'))
BEGIN
  SELECT RAISE(ABORT, 'Invalid or future doctors.dob');
END;

DROP TRIGGER IF EXISTS lab_reports_report_date_validate_insert;
CREATE TRIGGER lab_reports_report_date_validate_insert
BEFORE INSERT ON lab_reports
WHEN NEW.report_date IS NOT NULL AND trim(NEW.report_date) <> '' AND NEW.report_date NOT LIKE 'enc:v1:%'
 AND julianday(NEW.report_date) IS NULL
BEGIN
  SELECT RAISE(ABORT, 'Invalid lab_reports.report_date');
END;

DROP TRIGGER IF EXISTS lab_reports_report_date_validate_update;
CREATE TRIGGER lab_reports_report_date_validate_update
BEFORE UPDATE OF report_date ON lab_reports
WHEN NEW.report_date IS NOT NULL AND trim(NEW.report_date) <> '' AND NEW.report_date NOT LIKE 'enc:v1:%'
 AND julianday(NEW.report_date) IS NULL
BEGIN
  SELECT RAISE(ABORT, 'Invalid lab_reports.report_date');
END;
