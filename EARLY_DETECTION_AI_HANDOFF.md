# Early Detection AI Upgrade — Handoff Plan

## Purpose

Upgrade the Niraiva Healthcare platform into a report-driven early-detection system that can process different medical report types, retrieve patient history, identify possible abnormalities, and provide cautious AI-assisted interpretation.

This system is an early-screening and clinical-support tool. It must not automatically confirm a diagnosis, prescribe treatment, or replace a clinician.

## Current project context

The project is a Next.js App Router application using:

- Next.js, React, TypeScript, and Server Actions
- Turso/libSQL with Drizzle ORM
- NextAuth for authentication and role-based routing
- Cloudinary for report storage
- LlamaParse for PDF/document parsing
- Gemini API for AI extraction and explanation
- Existing Mistral usage remains in some older health-parameter analysis code

Important current files:

- `app/actions/labReports.ts` — report upload, extraction, storage, report history, lab analysis
- `lib/gemini.ts` — shared Gemini text-generation helper
- `lib/aiEarlyDetection.ts` — current rule-based early-detection logic
- `app/api/ai-summary/route.ts` — doctor consultation summary generation
- `app/actions/healthParameters.ts` — health-parameter analysis; currently contains older Mistral integration
- `db/schema.ts` — database tables and JSON report storage
- `components/AIEarlyDetectionCard.tsx` — early-detection UI
- `components/HealthParameters.tsx` — health history and parameter UI
- `components/doctor/DoctorPatientProfileView.tsx` — doctor patient-profile UI

The current system already has basic report extraction, health-parameter storage, rule-based screening, AI summaries, diagnostics, timelines, lab orders, and follow-up records.

## Scope decision

Doctor review/approval is deferred for now.

The system may generate provisional AI-assisted findings, but it must not automatically:

- Confirm a diagnosis
- Assign a definitive cancer stage
- Start or change treatment
- Create a prescription
- Convert a prediction into a confirmed diagnosis
- Automatically send a serious diagnosis to the patient

Doctor review can be added later as a separate approval workflow.

## Target workflow

### Step 1 — Upload medical reports

Accept PDFs, images, scanned reports, and other supported medical document formats.

Use:

- Next.js Server Actions for orchestration
- Cloudinary Upload API for file storage
- Server-side ownership and authorization checks

Validate file size, extension, MIME type, and actual file signature. Do not trust browser-provided MIME type alone.

### Step 2 — Validate and classify files

Check whether the document is readable, supported, corrupted, or empty.

Use normal TypeScript code for basic validation. Use Gemini only when classification requires understanding the content, for example identifying whether a document is a CBC, pathology report, lung scan, liver panel, or cardiac report.

### Step 3 — Extract medical information

Use LlamaParse for suitable PDFs and complex layouts.

Use Gemini multimodal capabilities for supported images, scans, and documents.

The extraction output should be structured and include:

- Test name
- Value
- Unit
- Reference range
- Status
- Report date
- Page number or source location where possible
- Source report ID
- Extraction confidence

Gemini should extract and structure the report. It should not independently diagnose the patient.

### Step 4 — Store extracted data

Use Turso/libSQL and Drizzle ORM.

Keep these separate:

1. Original uploaded report
2. Extracted factual values
3. Deterministic rule findings
4. ML model predictions
5. Gemini explanations
6. Doctor-confirmed observations

Original reports should be stored privately with access control. Every extracted result should be traceable to its source report and, where possible, its page or region.

Avoid relying only on one JSON blob for all medical information. A normalized report-test model should eventually be introduced while preserving the original extracted JSON for traceability.

### Step 5 — Retrieve previous patient history

Retrieve relevant earlier reports, health parameters, and timelines using Drizzle queries.

Patient history must be scoped to the authenticated patient and authorized clinical user.

Start with normal database retrieval. A vector database is not required initially. This is sufficient for an initial patient-history RAG workflow:

```text
Current report + relevant previous results + dates + source references
```

Only send the relevant history to the AI request, not every record by default.

### Step 6 — Analyse using rules, ML, and Gemini

Do not use one general LLM for every medical prediction.

Use:

- Clinical rules engine for reference ranges, missing values, and simple trends
- Specialty ML model for a validated specialty-specific prediction
- Gemini for interpretation, explanation, summarization, and uncertainty wording

Correct conceptual flow:

```text
Extracted facts
    ↓
Clinical rules + specialty ML model
    ↓
Gemini explanation using the evidence
```

If no validated specialty ML model exists, the output must explicitly say:

```text
No validated ML prediction was performed.
```

### Step 7 — Identify abnormalities and possible risks

Use deterministic code to:

- Compare values against appropriate reference ranges
- Identify high and low results
- Identify changes over time
- Identify missing information
- Detect possible risk indicators

The system must not treat one abnormal value as proof of disease.

The current `lib/aiEarlyDetection.ts` is a starting point for rule-based screening, but its thresholds and specialty rules need clinical review and versioning before production use.

### Step 8 — Generate AI-assisted analysis

Use the Gemini API with structured output.

Recommended default model configuration:

```env
GEMINI_MODEL=gemini-flash-latest
```

The prompt should include:

- Current report facts
- Relevant previous history
- Rule-based findings
- Specialty ML outputs, if available
- Applicable clinical guidance or reference context
- Source references

The output should contain:

- Report summary
- Normal findings
- Abnormal findings
- Historical comparison
- Possible explanations
- Risk indicators
- Missing information
- Suggested next steps for clinician consideration
- Clear limitations and uncertainty

The result should be labelled as AI-assisted screening or interpretation, not diagnosis.

### Step 9 — Validate AI output

Use TypeScript validation and deterministic checks before displaying output.

Validate:

- Required output structure
- Test names and values against extracted source data
- Units and reference ranges
- Source report references
- Unsupported or overconfident medical claims
- Missing uncertainty statements
- Prohibited prescriptions or confirmed diagnoses

Do not depend on a second LLM as the only safety validator. Use schemas and rules first.

AI-generated HTML must be sanitized before rendering. Prefer structured JSON and controlled UI rendering over unrestricted `dangerouslySetInnerHTML`.

### Step 10 — Doctor review

Deferred for now.

Future behavior should allow a clinician to approve, reject, or edit AI findings before important clinical changes occur.

### Step 11 — Update patient profile

Deferred until the approval workflow exists.

Only approved facts should be added as confirmed patient information. Original reports, AI output, and approved findings must remain traceable separately.

### Step 12 — Diagnostic pathway and follow-up

The platform can later use approved suggestions to:

- Create suggested investigations
- Track pending and completed tests
- Update a diagnostic pathway
- Create follow-up reminders
- Preserve the investigation timeline

AI should suggest. Application code should create tasks only after the required approval state exists.

### Step 13 — Monitoring and improvement

Track:

- Gemini, LlamaParse, and other API usage
- Token usage and rate limits
- Response time
- Failure and fallback rates
- Extraction accuracy
- Rule performance
- ML performance
- False positives and false negatives
- Model version and prompt version
- Data drift and specialty-specific performance

Extraction accuracy and ML prediction accuracy must be evaluated separately.

## Model and API responsibilities

| Responsibility | Recommended technology |
|---|---|
| Upload | Next.js Server Actions + Cloudinary Upload API |
| File validation | TypeScript validation and file-signature checks |
| PDF parsing | LlamaParse API |
| Image/scan understanding | Gemini multimodal API |
| Structured extraction | Gemini API with schema-controlled output |
| Database storage | Turso/libSQL + Drizzle ORM |
| History retrieval | Drizzle queries; optional RAG layer later |
| Reference-range checks | Deterministic TypeScript rules |
| Specialty prediction | Separate validated specialty ML model API |
| Explanation and summary | Gemini API |
| Output validation | TypeScript schemas and deterministic checks |
| Follow-up tasks | Database, Server Actions, and email services |
| Monitoring | Application logs, metrics, usage tracking, and evaluation pipeline |

Not every step should call Gemini. Upload, storage, history retrieval, reference checks, and safety gates should primarily be normal application code.

## Specialty-model readiness

When a validated specialty model is later available, the common pipeline should remain unchanged. Add a specialty module and register it through a router:

```text
Report classifier
    ↓
Specialty router
    ├── General analyzer
    ├── Lung analyzer
    ├── Liver analyzer
    └── Cardiac analyzer
```

Each specialty module may contain:

- Input/output types
- Clinical rules
- Model adapter
- Gemini explanation prompt
- Specialty validator
- Evaluation tests

The upload, storage, history, and dashboard systems should be shared.

## Accuracy expectations

The architecture can support measurable early-detection accuracy, but accuracy does not come automatically from using Gemini.

Before claiming accuracy, evaluate:

- Extraction accuracy
- Sensitivity
- Specificity
- Precision
- Recall
- False-negative rate
- Calibration and confidence
- Performance on different populations and report formats
- External or prospective validation data

The first production use case should be narrow, such as one well-defined abnormality from one report type, rather than attempting to detect every disease at once.

The system should support an `insufficient_data` or `unable_to_assess` outcome and abstain when the evidence is weak.

## Recommended implementation order

1. Define normalized report, extracted-fact, finding, prediction, and source-reference types.
2. Build upload validation and private storage flow.
3. Build report classification and extraction adapters.
4. Store extracted facts with source references.
5. Build patient-scoped history retrieval.
6. Build deterministic reference-range and trend rules.
7. Add structured Gemini interpretation.
8. Add response validation and safe rendering.
9. Add monitoring and evaluation datasets.
10. Add one specialty ML model only after the common pipeline is stable.
11. Add doctor approval workflow later.

## Important handoff instruction

Do not implement doctor approval, automatic diagnosis confirmation, prescriptions, or automatic treatment changes in the current phase. Keep AI outputs provisional, evidence-linked, uncertainty-aware, and separate from confirmed medical records.

## Architecture decision: common layer plus specialties

Use one reusable common layer and separate specialty modules.

```text
Common Layer
├── Upload and validation
├── File classification
├── LlamaParse/Gemini extraction
├── Data normalization
├── Patient-history retrieval
├── Source references
├── Common safety validation
└── Common result format
          ↓
Specialty Router
          ↓
Specialty Layer
├── Oncology analyzer
├── Lung analyzer
├── Cardiac analyzer
├── Renal analyzer
└── Other specialty analyzers
          ↓
Common Gemini Interpretation Layer
          ↓
Common UI and reporting layer
```

Do not build a separate complete application or complete LLM workflow for every disease. Reuse the common upload, extraction, storage, history, Gemini explanation, validation, and UI layers.

Each specialty can provide its own clinical rules, ML model adapter, prompt additions, interpretation, evaluation tests, and metrics.

Gemini should be the common language and explanation layer. Specialty ML models and clinical rules should produce disease-specific predictions. Gemini should explain those results rather than act as the only validated disease detector.

## Priority: oncology first

The first specialty implementation should be oncology. Lung, cardiac, renal, liver, and other specialty analyzers can be added after the oncology workflow is stable.

```text
Oncology report
    ↓
Common extraction and normalization
    ↓
Oncology router
    ↓
Oncology rules + oncology ML model, if available
    ↓
Gemini evidence-based explanation
    ↓
Common validated early-detection result
```

The oncology analyzer should support relevant information such as tumor biomarkers and trends, pathology findings, imaging findings when available, diagnosis dates, stage/TNM metadata when explicitly present, care-phase metadata, and missing or conflicting information.

An abnormal oncology marker must not automatically be treated as proof of cancer or progression.

## Project datasets for oncology

Use the existing project data as development and testing fixtures for the first oncology phase:

```text
usecase/oncology-demo-data/
usecase/Nirava-OnCOTrack*.pdf
Sample Pdf/
```

Review these files for authorization, privacy, and de-identification before model evaluation or training. PDFs and images are not automatically a labelled training dataset. Create a dataset manifest with report ID, report type, source pages, structured findings, expected labels, specialist-reviewed ground truth where possible, and patient-level train/validation/test splits.

## Two-person development split

### Person 1 — Common data pipeline and oncology data preparation

Own the common-layer files:

```text
early-detection/types.ts
early-detection/upload.ts
early-detection/fileValidation.ts
early-detection/classification.ts
early-detection/extraction.ts
early-detection/normalization.ts
early-detection/history.ts
```

Responsibilities: upload and validation, report classification, LlamaParse/Gemini extraction adapters, standard test/value/unit/date format, source references, patient-scoped history, and oncology dataset fixtures.

### Person 2 — Oncology analysis and interpretation

Own the specialty and analysis files:

```text
early-detection/clinicalRules.ts
early-detection/riskAnalysis.ts
early-detection/oncologyAnalyzer.ts
early-detection/aiInterpretation.ts
early-detection/responseValidator.ts
early-detection/prompts.ts
early-detection/index.ts
```

Responsibilities: oncology rules, biomarker and trend analysis, oncology ML adapter when available, Gemini explanation, confidence and uncertainty handling, unsupported-claim checks, and structured early-detection output.

Assign shared integration files to one owner only, especially `app/actions/labReports.ts` and `components/AIEarlyDetectionCard.tsx`. Agree on `types.ts` first. Merge in this order:

```text
shared types → common pipeline → oncology analysis → integration → tests
```

## Accuracy expectations

The completed system can process oncology reports, retrieve history, apply rules, call a specialty model, and generate a provisional Gemini explanation. It cannot claim doctor-level accuracy simply because Gemini is used.

Measure extraction accuracy, sensitivity, specificity, precision, recall, false-negative rate, confidence calibration, and performance across report formats and patient groups. The first release should support `insufficient_data` and `unable_to_assess` outcomes and abstain when evidence is weak.
