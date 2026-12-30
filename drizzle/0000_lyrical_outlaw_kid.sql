-- Canonical authentication and profile baseline for fresh databases.
-- users is created before tables that reference it; accounts uses the
-- NextAuth provider composite key and includes the application password/ban fields.
CREATE TABLE `users` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text,
  `email` text NOT NULL,
  `emailVerified` integer,
  `image` text,
  `password` text,
  `role` text DEFAULT 'pending' NOT NULL,
  `is_onboarded` integer DEFAULT false,
  `custom_id` text,
  `is_banned` integer DEFAULT false
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_custom_id_unique` ON `users` (`custom_id`);
--> statement-breakpoint
CREATE TABLE `accounts` (
  `userId` text NOT NULL,
  `type` text NOT NULL,
  `provider` text NOT NULL,
  `providerAccountId` text NOT NULL,
  `refresh_token` text,
  `access_token` text,
  `expires_at` integer,
  `token_type` text,
  `scope` text,
  `id_token` text,
  `session_state` text,
  PRIMARY KEY (`provider`, `providerAccountId`),
  FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `accounts_user_id_idx` ON `accounts` (`userId`);
--> statement-breakpoint
CREATE TABLE `doctors` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL,
  `dob` text,
  `age` integer,
  `gender` text,
  `phone_number` text,
  `address` text,
  `city` text,
  `marital_status` text,
  `emergency_contact_name` text,
  `emergency_contact_phone` text,
  `guardian_name` text,
  `guardian_relation` text,
  `specialization` text NOT NULL,
  `clinic_name` text,
  `license_number` text NOT NULL,
  `experience_years` integer,
  `degree` text,
  `hospital_timing` text,
  `working_days` text,
  `bio` text,
  `approval_status` text DEFAULT 'approved',
  `created_at` integer,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `doctors_user_id_unique` ON `doctors` (`user_id`);
--> statement-breakpoint
CREATE TABLE `patients` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL,
  `dob` text,
  `age` integer,
  `gender` text,
  `phone_number` text,
  `address` text,
  `city` text,
  `marital_status` text,
  `emergency_contact_name` text,
  `emergency_contact_phone` text,
  `guardian_name` text,
  `guardian_relation` text,
  `blood_group` text,
  `height` text,
  `weight` text,
  `allergies` text,
  `current_medications` text,
  `past_surgeries` text,
  `chronic_conditions` text,
  `lifestyle` text,
  `medical_history` text,
  `created_at` integer,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `patients_user_id_unique` ON `patients` (`user_id`);
--> statement-breakpoint
CREATE TABLE `sessions` (
  `sessionToken` text PRIMARY KEY NOT NULL,
  `userId` text NOT NULL,
  `expires` integer NOT NULL,
  FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_id_idx` ON `sessions` (`userId`);
--> statement-breakpoint
CREATE TABLE `verificationToken` (
  `identifier` text NOT NULL,
  `token` text NOT NULL,
  `expires` integer NOT NULL,
  PRIMARY KEY (`identifier`, `token`)
);
