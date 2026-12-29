# Codex

**HEALTHCARE PLATFORM / TECHNICAL AUDIT**

## Application security and database audit

Repository structure, patient data, ABDM and FHIR R4

Prepared 27 December 2026

---

## Release assessment

**NOT PRODUCTION-READY**

The review found that people could access some patient records without signing in. Doctors could also open records without a verified assignment. Resolve these access gaps before using the application with real patient data.

## Reported scores

| Area | Score | Finding |
|---|---:|---|
| Folder and file structure | 65% | Testing and CI missing |
| Security and API protection | 35% | Critical access gaps |
| Database table structure | 72% | Weak links between records |
| Database security | 43% | Tenant isolation missing |
| ABDM database foundation | 68% | Core tables in place |
| Full ABDM readiness | 40% | Gateway work outstanding |
| FHIR database foundation | 62% | Generic R4 storage in place |
| Full FHIR readiness | 38% | Validation and exchange gaps |
| Database production readiness | 52% | Overall database assessment |

### How to read the scores

The 52% rating applies only to database production readiness. The reviews give no combined application score or scoring formula. Foundation scores describe what the database can store. Full readiness also considers validation, access controls and exchange with other systems.

---

# Contents and verification

Select a section to open it. The application review examined source code and the repository. The database review also reported live checks, which appear on page 6.

| Page | Section | Details |
|---:|---|---|
| 03 | Folder and file structure | 11 areas |
| 04 | Access to patient records | Server Actions and doctor access |
| 05 | Security controls and dependencies | Uploads, AI, infrastructure and packages |
| 06 | Live database and table inventory | 45 tables and 9 reported checks |
| 07 | Database relationships | 13 findings |
| 08 | Database security and migrations | 16 controls |
| 09 | ABDM readiness | Database foundation and production use |
| 10 | FHIR R4 readiness | Storage, validation and exchange |
| 11 | Application priorities | 10 actions |
| 12 | Database priorities | 8 actions |

## Application verification results

| Check | Result | Details |
|---|---|---|
| TypeScript | Passed | The type check completed without errors. |
| Security script | 4 passed, 1 failed | The failed check concerns backup protection. |
| Backup encryption | Failed | The required verification script was missing. |
| Production dependencies | 18 findings | 5 critical, 9 high and 4 moderate vulnerabilities. |
| ESLint | Failed | Approximately 578 problems remained. |
| Git working tree | Unchanged | The reviewer preserved existing local changes. |

### Scope and limits

Both supplied reviews describe read-only work. The reviewers report no changes to files or database records. The results are reproduced here without rerunning the checks. Static review cannot rule out runtime vulnerabilities, and the database checks do not establish certification.

---

# 01 / APPLICATION REVIEW

# Folder and file structure

The structure scored 65%. The Next.js layout is usable, but the repository contains sensitive files and lacks automated tests and deployment checks.

| Area / status | Reported findings |
|---|---|
| **Next.js layout — Good** | The main directories are in place. They include `app`, `components`, `lib`, `db` and `public`. |
| **Database layout — Needs work** | Core tables do not consistently include `hospital_id` or an equivalent tenant boundary. This leaves gaps for multi-hospital use. |
| **Documentation — Poor** | `Projectguide.md` describes Prisma, Neon, Cloudflare R2 and Zod. The implementation uses Drizzle, Turso/libSQL and Cloudinary. |
| **Testing — Poor** | The review found no tests or `__tests__` directories and no Jest, Vitest, Playwright or Cypress setup. |
| **CI/CD — Poor** | The review found no GitHub Actions workflow, GitLab pipeline, Dockerfile or deployment validation. |
| **Python and ML — Needs separation** | `ml-service`, `early-detection` and the model binaries share the application repository. The review describes this layout as functional but difficult to separate from application code. |
| **Generated files — Poor** | Git tracks compiled Python files with the `.pyc` extension. |
| **Healthcare samples — Critical concern** | The `usecase` folder contains patient-named PDFs and JPEGs. It also contains `Niraiva_Healthcare_Login_Details` and `.env.pdf`. The filename suggests sensitive contents. The review did not confirm what was inside. |
| **TypeScript — Good** | The command `npx tsc --noEmit --incremental false` passed. |
| **ESLint — Poor** | The lint check failed with approximately 578 reported problems. |
| **Package scripts — Needs work** | Build, development and lint commands exist. The review found no package scripts for testing, security verification or CI checks. |

---

# Access to patient records

Security and API protection scored 35%. The main issue is inconsistent authorization. Several actions accept a record ID without verifying that the caller can access that record.

| Area / rating | Reported access gaps |
|---|---|
| **API authentication — High** | Some routes require authentication. The verification script does not cover Server Actions or check whether the signed-in user may access a particular record. |
| **Server Actions — Critical** | Campaign, support, health bot, health parameters and parts of lab reports lack authentication or ownership checks. |
| **Campaign data — Critical** | `getCampaignLiveStats` exposes patient names, IDs and health conditions without authentication. See `app/actions/campaign.ts`, line 173. |
| **Support tickets — Critical** | A caller can read every ticket and change a ticket’s status without signing in. See `app/actions/support.ts`, line 74. |
| **Lab reports — Critical** | `getLabReports`, `getReportPdf`, `generateLabAnalysis`, health history and related actions accept IDs without reliable ownership checks. See `app/actions/labReports.ts`, line 641. |
| **Health bot — Critical** | Callers can supply an arbitrary `userId` to retrieve patient context. See `app/actions/healthBot.ts`, line 8. |
| **Doctor authorization — Critical** | Doctor pages verify the doctor role without consistently checking the patient assignment or whether the patient has given the required consent. |
| **Patient search — High** | Any authenticated doctor can search for patients and receive broad patient details. See `app/api/doctor/search-patients/route.ts`, line 8. |
| **Doctor pages — High** | Patient profile, history and consultation pages accept arbitrary patient IDs without requiring a matching doctor-patient relationship. |
| **Doctor onboarding — High** | Users can submit the doctor role during onboarding. The review found no clearly enforced approval process in `app/api/onboarding/route.ts`, line 1. |

---

# Security controls and dependencies

The review found working password and session protections. It also reported critical risks in production dependencies and sensitive files stored in Git.

| Area / rating | Reported controls and risks |
|---|---|
| **Security headers — Good** | `next.config.ts`, line 1, sets HSTS, Content Security Policy (CSP), X-Frame-Options and nosniff. The CSP still needs stricter rules. |
| **Passwords — Good** | The application uses bcrypt to hash passwords. |
| **Signed sessions — Good** | Custom sessions use HMAC signing, expiration and timing-safe comparison. |
| **AI-generated HTML — High** | `components/HealthBot.tsx` line 151 and `components/HealthParameters.tsx` line 588 use `dangerouslySetInnerHTML`. Unsanitized output poses a cross-site scripting (XSS) risk. |
| **CSP restrictions — High** | The policy allows `unsafe-inline`, `unsafe-eval` and broad `https:` sources. It lacks a strict `frame-ancestors` rule. |
| **Uploads — High** | File validation and access checks vary. Some actions accept arbitrary URLs or file inputs. |
| **Cloudinary files — High** | Some report URLs may be exposed directly and opened in a new tab without strong access protection. |
| **ML service — High** | `/predict` and `/predict-ct` lack authentication in `ml-service/main.py`, line 1. Risk increases if external callers can reach them. |
| **Model loading — High** | Using `torch.load(..., weights_only=False)` can be dangerous if someone has tampered with the model files. |
| **Dependencies — Critical** | `npm audit --omit=dev` reported 18 production vulnerabilities, including 5 critical, 9 high and 4 moderate. |
| **Backup security — High** | `scripts/verify-security.mjs` reported that the required backup encryption and verification script was missing. |
| **Audit logging — High** | `SECURITY.md`, line 1, identifies audit logging as an integration task that remains open. |
| **Rate limiting — Medium / High** | Rate limits live in one process. Counts can reset or differ across instances. |
| **Repository files — Critical** | The repository includes patient documents, images, model binaries and a PDF whose name suggests login and environment details. |

---

# 02 / DATABASE AND STANDARDS

# Live database and table inventory

The database review reports a working connection and 45 tables. The reviewer rated overall database production readiness at 52%. The checks below describe the database at the time of that review.

| Layer | Tables and relationships |
|---|---|
| **Identity and authentication** | `users`, `accounts`, `sessions`, `verificationToken`. Correct basic relationships. |
| **User profiles** | `patients`, `doctors`, `lab_accounts`, `staff_accounts`. Correct, but hospital/tenant ownership is incomplete. |
| **Doctor-patient access** | `doctor_patient_relations`, `doctor_private_notes`. Tables exist, but application queries do not always enforce this relationship. |
| **Clinical records** | `lab_reports`, `health_parameters`, `medications`, `prescriptions`, `patient_conditions`, `patient_allergies`, `patient_diagnostics`, `patient_vitals`, `diabetes_records`, `ai_test_results`. Mostly logically connected to patients. |
| **Operations** | `lab_orders`, `timeline_events`, `pre_checkins`, `post_checkins`, `support_tickets`, `deleted_accounts`. Some important relationships are only plain text fields. |
| **ABDM foundation** | 15 `abdm_*` tables. Good additive foundation with indexes and foreign keys. |
| **FHIR storage** | `fhir_resource_records`, `fhir_resource_history`, `fhir_reference_links`. These tables provide generic storage. A full FHIR server is still absent. |
| **Configuration** | `interoperability_settings`. The active setting at the time of review was internal. |

### Reported live checks

- **Integrity:** 45 tables, foreign keys enabled and 0 foreign-key violations.
- **Verification:** ABDM foundation, ABDM readiness, FHIR R4 database and interoperability settings checks all passed.
- **Password storage:** All checked user, lab and staff accounts had password hashes (100%).
- **Mode:** The active mode was internal. The database checks did not demonstrate full ABDM or FHIR integration.

---

# Database relationships

The table structure scored 72%. The live check found no broken foreign keys. It cannot detect a missing appointment or staff link when the database stores that link as plain text.

| Relationship / status | Reported database behaviour |
|---|---|
| **Patient ownership — Good** | Most clinical tables reference `patients.id`. |
| **Doctor ownership — Partial** | Many tables have `doctor_id`, but application access checks are inconsistent. |
| **Doctor-patient assignment — Partial** | `doctor_patient_relations` exists, but several doctor pages do not require a matching relation. |
| **Appointment references — Weak** | `pre_checkins.appointment_id` and `post_checkins.appointment_id` are plain text, not foreign keys to `timeline_events`. |
| **Staff references — Weak** | `patient_vitals.recorded_by` stores a staff name instead of a `staff_accounts.id`. |
| **Lab order history — Weak** | `doctor_name` and `paid_by` store text without foreign keys to the people responsible. |
| **Medication history — Weak** | `added_by` stores text without a link to the responsible user, doctor or staff account. |
| **ABDM participants — Weak** | `requesterId` and `receiverId` are free text. No enforced link identifies the requester or receiver. |
| **Source record mapping — Weak** | `sourceTable` and `sourceRecordId` can point to different tables. Both are text fields, so the database cannot guarantee that the source record exists. |
| **Duplicate clinical data — Risk** | Patient medical information exists both as legacy text fields and structured tables. |
| **Tenant/hospital isolation — Missing** | Core healthcare tables do not consistently contain `hospital_id` or `organization_id`. |
| **Indexing — Good overall** | Important primary, unique and lookup indexes exist. |
| **Enum validation — Partial** | Some triggers validate status values, but many clinical and interoperability values remain unrestricted. |

---

# Database security and migrations

Database security scored 43%. The review found four critical gaps across row access, database authorization, application checks and hospital isolation.

| Control | Reported findings | Rating |
|---|---|---|
| Database connection | The connection works through Turso/libSQL and Drizzle. | Good |
| Foreign keys | The live database enforces foreign keys. | Good |
| Password storage | The live verification found bcrypt password hashes. | Good |
| Row-level security | The current design does not provide row-level security. | Critical |
| Database permissions | The database lacks authorization checks for record access. | Critical |
| Application permissions | Server Actions and queries apply authorization inconsistently. | Critical |
| Patient data | Medical fields, raw text and analysis are stored as ordinary text. | High |
| Lab PDFs | `file_data` can hold base64 file contents in the database. | High |
| OAuth tokens | The `refresh_token`, `access_token` and `id_token` columns lack application-level encryption. | High |
| Account archive | `profile_snapshot` can retain sensitive patient or doctor data after account deletion. | High |
| Tenant isolation | The main tables lack enforced boundaries between hospitals. | Critical |
| Audit coverage | An ABDM audit table exists. Routine reads and writes are not consistently logged. | High |
| Audit hash chain | A chain exists. Its behaviour under concurrent writes and its resistance to tampering remain unproven. | Medium / High |
| Data retention | The review found no clear database-level retention or deletion policy. | High |
| Backup protection | Backup encryption verification remains incomplete. | High |
| Migration consistency | The journal omits SQL migration files. A clean deployment could differ from the live database. | High |

### Seven SQL files and two journal entries

The repository contains migrations 0000 through 0006. At line 1, `drizzle/meta/_journal.json` lists two entries, and the second tag does not match the filenames. The live tables and triggers exist, but startup changes in `db/index.ts` line 20 can hide migration gaps. This puts clean deployments and disaster recovery at risk.

---

# ABDM readiness

The Ayushman Bharat Digital Mission (ABDM) database foundation scored 68%. Full production readiness scored 40%. The review separates available storage from live exchange and official validation.

| Component / status | Available features and remaining work |
|---|---|
| **Patient identifiers — Present** | The database has an identifier table and a verification history. An AES-256-GCM helper supports encrypted storage, and a search hash supports identifier lookup. |
| **Consent and audit — Present** | The schema includes consent records, consent artifacts and audit events with hash chaining. The review did not establish tamper resistance under concurrent writes. |
| **Facilities and practitioners — Present** | The schema includes organization and facility records, practitioners and practitioner roles. |
| **Clinical information — Present** | The database has encounter records, clinical resource records, documents and document versions. |
| **Coding and exchange — Present** | Terminology mappings and exchange transaction tracking are available. The database foundation and readiness checks passed. |
| **Official gateway — Not implemented** | The review found no integration with the official ABDM gateway. |
| **Profile validation — Not implemented** | The application does not implement official ABDM profile validation. |
| **HIP and HIU workflows — Partial** | Workflows for Health Information Providers (HIPs) and Health Information Users (HIUs) are incomplete. |
| **Certification — Not demonstrated** | `lib/abdm/README.md`, line 20, describes a foundation. The project does not claim ABDM certification, and the review provides no certification evidence. |
| **Active mode — Internal** | The live setting was `internal`. ABDM mode was inactive at the time of the review. |

### Separate the identifier keys

In `lib/abdm/identifier-security.ts`, line 23, a missing `ABDM_IDENTIFIER_HASH_KEY` causes the application to reuse the encryption key. The audit recommends requiring separate encryption and hashing keys.

---

# FHIR R4 readiness

The Fast Healthcare Interoperability Resources (FHIR) database foundation scored 62%. Full production interoperability scored 38%. The application can store R4 resources, but external exchange remains unavailable.

| Component / status | Available features and remaining work |
|---|---|
| **Resource storage — Present** | The database stores resources and supports FHIR JSON. The version column defaults to R4 4.0.1. |
| **History and hashes — Present** | The model supports resource versioning, resource history and a payload hash. |
| **Links and profiles — Present** | The database supports patient links, resource reference links and profile URLs. |
| **Resource mapping — Present** | Generic resource mapping covers Patient, Practitioner and Organization. Clinical mappings include Observation, DiagnosticReport, Medication, Condition and Allergy. |
| **Schema validation — Missing** | The application lacks full FHIR schema validation. The database verification script passed, but that check does not establish full resource validity. |
| **HL7 validator — Missing** | The application has no integration with the official HL7 validator. The local validator describes this limit in `lib/interoperability/fhir-validation.ts`, line 40. |
| **Terminology — Missing** | Complete terminology validation is absent. The review cannot establish that all coded values meet the relevant terminology requirements. |
| **Reference integrity — Partial** | Links may point to external resources or remain unresolved. The database cannot guarantee that every reference resolves. |
| **Payload consistency — Missing** | The review found no checks that compare resource payloads with the corresponding database records. |
| **FHIR server and exchange — Not present** | The application has no FHIR server REST API and does not exchange resources with an external FHIR server. |

### Scope of the generic adapter

`lib/interoperability/README.md`, line 13, says the generic adapter does not call an external FHIR server. The review found no evidence of a complete or certified FHIR implementation. The active mode remained internal.

---

# 03 / REMEDIATION

# Application priorities

The application audit ranks these ten actions in order. Each action includes a suggested check for the engineering team. These checks have yet to be run for this report.

## 01 — Require authorization for every Server Action

Verify the caller’s session and permissions inside each action. Confirm an unauthorized call returns no protected data and makes no changes.

## 02 — Check patient ownership, doctor assignment and consent

Use separate test patients and doctors. Confirm each doctor can access only the records covered by the required relationship and consent.

## 03 — Remove sensitive files from the repository

Remove patient documents, login details and sensitive sample files. Check the tracked files and history for remaining copies.

## 04 — Close gaps in lab reports, support tickets and campaign data

Confirm that signed-out users cannot read reports, obtain patient screening details or view and change support tickets.

## 05 — Sanitize AI-generated HTML and strengthen CSP

Confirm that rendered AI responses cannot run untrusted markup. Review allowed scripts, source domains and the `frame-ancestors` policy.

## 06 — Update or replace vulnerable production dependencies

Review the 18 reported findings, update affected packages and rerun `npm audit --omit=dev`. Record any unresolved issues.

## 07 — Restrict access to the ML service

Require authentication and network restrictions for both prediction routes. Confirm only approved clients can submit requests.

## 08 — Verify encrypted backups and protect the audit log

Restore a verified encrypted backup in a test environment. Confirm clinical reads and writes create audit events and that ordinary users cannot alter the history.

## 09 — Isolate healthcare records by hospital

Check that users in one hospital cannot search, read or change another hospital’s records without explicit access.

## 10 — Add automated testing and deployment checks

Run tests, security checks and deployment validation in CI. Confirm a failed required check stops the release.

---

# Database priorities

The database review lists eight priorities. Keep interoperability in internal mode while the team addresses patient access, deployment consistency and standards validation.

## 01 — Isolate every hospital’s healthcare records

Apply hospital or tenant ownership consistently across healthcare tables. Use two test hospitals to verify that the same query returns only records the caller can access.

## 02 — Authorize every patient-data query

Check access before each read or write, including staff, doctor and Server Action paths. Confirm that a known record ID alone never grants access.

## 03 — Replace text references with enforceable links

Use foreign keys where possible for appointments, staff, medication authors, lab orders and exchange participants. Identify existing links that cannot be matched before migration.

## 04 — Reconcile migration files and the Drizzle journal

Match migrations 0000-0006 to the journal entries and tags. Test a clean database build and compare its tables and triggers with the live schema before application startup.

## 05 — Encrypt or remove sensitive fields

Review raw documents, medical analysis, OAuth tokens and archived profile snapshots. Remove unnecessary values and protect sensitive data that must be retained.

## 06 — Require separate ABDM keys

Configure independent encryption and search-hash keys. Confirm that a missing hash key cannot silently cause the application to reuse the encryption key.

## 07 — Add official ABDM and FHIR validation

Check profiles, terminology, references and payload consistency with the applicable official validators. Retain validation evidence before making compliance claims.

## 08 — Keep interoperability mode set to internal

Keep the internal setting until the real ABDM and FHIR workflows are implemented and tested. Verify end-to-end exchange before switching to an external mode.

---

*Codex / Healthcare platform audit — 12 pages*
