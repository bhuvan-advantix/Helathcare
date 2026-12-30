-- Run only after scripts/migrate-patient-data-and-payloads.mjs has imported
-- all three legacy fields into their normalized tables and cleared their values.
ALTER TABLE patients DROP COLUMN allergies;
ALTER TABLE patients DROP COLUMN current_medications;
ALTER TABLE patients DROP COLUMN chronic_conditions;
