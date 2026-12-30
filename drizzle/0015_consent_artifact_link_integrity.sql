-- Enforce the optional reverse link from a consent record to its selected artifact.
-- The artifact already has a foreign key to its owning consent record, so triggers
-- keep this reciprocal pointer valid without rebuilding the circular table pair.
CREATE TRIGGER IF NOT EXISTS abdm_consent_record_artifact_validate_insert
BEFORE INSERT ON abdm_consent_records
WHEN NEW.consent_artifact_id IS NOT NULL
 AND NOT EXISTS (
   SELECT 1
   FROM abdm_consent_artifacts a
   WHERE a.id = NEW.consent_artifact_id
     AND a.consent_record_id = NEW.id
 )
BEGIN
  SELECT RAISE(ABORT, 'Invalid consent artifact link');
END;

CREATE TRIGGER IF NOT EXISTS abdm_consent_record_artifact_validate_update
BEFORE UPDATE OF consent_artifact_id, id ON abdm_consent_records
WHEN NEW.consent_artifact_id IS NOT NULL
 AND NOT EXISTS (
   SELECT 1
   FROM abdm_consent_artifacts a
   WHERE a.id = NEW.consent_artifact_id
     AND a.consent_record_id = NEW.id
 )
BEGIN
  SELECT RAISE(ABORT, 'Invalid consent artifact link');
END;

CREATE TRIGGER IF NOT EXISTS abdm_consent_artifact_record_pointer_clear
AFTER DELETE ON abdm_consent_artifacts
BEGIN
  UPDATE abdm_consent_records
  SET consent_artifact_id = NULL
  WHERE consent_artifact_id = OLD.id;
END;

CREATE TRIGGER IF NOT EXISTS abdm_consent_artifact_record_pointer_update_guard
BEFORE UPDATE OF id, consent_record_id ON abdm_consent_artifacts
WHEN EXISTS (
  SELECT 1
  FROM abdm_consent_records r
  WHERE r.consent_artifact_id = OLD.id
    AND (NEW.id <> OLD.id OR NEW.consent_record_id <> r.id)
)
BEGIN
  SELECT RAISE(ABORT, 'Cannot move a referenced consent artifact');
END;
