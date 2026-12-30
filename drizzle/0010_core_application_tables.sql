-- Core application tables absent from the original migration baseline. Safe to rerun: existing tables and indexes are preserved. Creates missing tables/indexes only; does not rewrite or delete rows.
CREATE TABLE IF NOT EXISTS `ai_test_results` (
	`id` text PRIMARY KEY NOT NULL,
	`lab_report_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`result_type` text DEFAULT 'AI_TEST_RESULT' NOT NULL,
	`model_name` text NOT NULL,
	`model_version` text,
	`input_features` text NOT NULL,
	`output` text NOT NULL,
	`validation_status` text DEFAULT 'validated' NOT NULL,
	`created_at` integer,
	FOREIGN KEY (`lab_report_id`) REFERENCES `lab_reports`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `deleted_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`original_user_id` text,
	`name` text,
	`email` text,
	`role` text,
	`custom_id` text,
	`reason` text,
	`deleted_at` integer,
	`profile_snapshot` text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `diabetes_records` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`doctor_id` text,
	`hba1c` text NOT NULL,
	`fasting_glucose` text,
	`post_prandial_glucose` text,
	`insulin_dosage` text,
	`glycemic_variability` text,
	`retinopathy_status` text DEFAULT 'Clear',
	`nephropathy_status` text DEFAULT 'Normal',
	`neuropathy_status` text DEFAULT 'None',
	`notes` text,
	`test_date` text NOT NULL,
	`recorded_at` integer,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `doctor_patient_relations` (
	`id` text PRIMARY KEY NOT NULL,
	`doctor_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`added_at` integer,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `doctor_patient_unique` ON `doctor_patient_relations` (`doctor_id`,`patient_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `doctor_private_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`doctor_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`note_content` text NOT NULL,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `doctor_private_notes_patient_idx` ON `doctor_private_notes` (`patient_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `health_parameters` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`lab_report_id` text,
	`parameter_name` text NOT NULL,
	`value` text NOT NULL,
	`unit` text,
	`reference_range` text,
	`status` text,
	`test_date` text,
	`created_at` integer,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lab_report_id`) REFERENCES `lab_reports`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `health_parameters_patient_test_date_idx` ON `health_parameters` (`patient_id`,`test_date`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `lab_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`lab_name` text NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`city` text,
	`phone` text,
	`is_active` integer DEFAULT true,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `lab_accounts_email_unique` ON `lab_accounts` (`email`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `lab_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`doctor_id` text,
	`doctor_name` text,
	`name` text NOT NULL,
	`type` text DEFAULT 'lab' NOT NULL,
	`notes` text,
	`is_paid` integer DEFAULT false,
	`paid_at` integer,
	`paid_by` text,
	`ordered_at` integer,
	`ordered_date` text,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `lab_orders_patient_ordered_idx` ON `lab_orders` (`patient_id`,`ordered_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `lab_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`file_name` text NOT NULL,
	`report_date` text,
	`lab_name` text,
	`patient_name` text,
	`doctor_name` text,
	`extracted_data` text NOT NULL,
	`raw_text` text,
	`analysis` text,
	`file_size` integer,
	`page_count` integer,
	`file_data` text,
	`cloudinary_url` text,
	`uploaded_at` integer,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `lab_reports_patient_uploaded_idx` ON `lab_reports` (`patient_id`,`uploaded_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `medications` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`name` text NOT NULL,
	`dosage` text,
	`purpose` text,
	`start_date` text,
	`frequency` text,
	`duration_days` integer,
	`status` text DEFAULT 'Active',
	`added_by` text DEFAULT 'Self',
	`created_at` integer,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `medications_patient_status_idx` ON `medications` (`patient_id`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `patient_allergies` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`allergen` text NOT NULL,
	`severity` text,
	`reaction` text,
	`status` text DEFAULT 'active',
	`added_by` text DEFAULT 'patient',
	`doctor_id` text,
	`created_at` integer,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `patient_allergies_patient_status_idx` ON `patient_allergies` (`patient_id`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `patient_conditions` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`condition_name` text NOT NULL,
	`diagnosed_date` text,
	`status` text DEFAULT 'active',
	`added_by` text DEFAULT 'patient',
	`doctor_id` text,
	`created_at` integer,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `patient_conditions_patient_status_idx` ON `patient_conditions` (`patient_id`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `patient_diagnostics` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`doctor_id` text,
	`condition_name` text NOT NULL,
	`condition_status` text DEFAULT 'stable',
	`nodes` text DEFAULT '[]' NOT NULL,
	`clinical_notes` text,
	`treatment_plan` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `patient_vitals` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`blood_pressure` text,
	`temperature` text,
	`weight` text,
	`height` text,
	`pulse_rate` text,
	`spo2` text,
	`recorded_by` text,
	`notes` text,
	`recorded_at` integer,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `patient_vitals_patient_recorded_idx` ON `patient_vitals` (`patient_id`,`recorded_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `prescriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`doctor_id` text,
	`consultation_data` text NOT NULL,
	`cloudinary_url` text NOT NULL,
	`prescribed_at` integer,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `prescriptions_patient_prescribed_idx` ON `prescriptions` (`patient_id`,`prescribed_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `staff_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`staff_name` text NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`role` text DEFAULT 'staff' NOT NULL,
	`hospital_name` text,
	`phone` text,
	`is_active` integer DEFAULT true,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `staff_accounts_email_unique` ON `staff_accounts` (`email`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `support_tickets` (
	`id` text PRIMARY KEY NOT NULL,
	`ticket_number` text NOT NULL,
	`user_name` text NOT NULL,
	`user_email` text NOT NULL,
	`selected_page` text NOT NULL,
	`message` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`priority` text DEFAULT 'medium',
	`created_at` integer,
	`updated_at` integer,
	`resolved_at` integer,
	`user_id` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `support_tickets_ticket_number_unique` ON `support_tickets` (`ticket_number`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `timeline_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`event_date` text NOT NULL,
	`event_type` text NOT NULL,
	`status` text DEFAULT 'pending',
	`report_id` text,
	`doctor_id` text,
	`created_by` text DEFAULT 'patient',
	`created_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`report_id`) REFERENCES `lab_reports`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `timeline_events_user_date_idx` ON `timeline_events` (`user_id`,`event_date`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `timeline_events_doctor_date_idx` ON `timeline_events` (`doctor_id`,`event_date`);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `timeline_events_id_user_id_unique` ON `timeline_events` (`id`,`user_id`);