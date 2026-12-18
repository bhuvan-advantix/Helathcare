# Oncology Dataset

This directory is reserved for de-identified or synthetic development data.
Do not place identifiable patient records here unless the project has approved
the storage, access, and processing arrangement.

## File locations

```text
raw/pdf/       original PDF reports
raw/images/    scanned report images (png, jpg, jpeg, webp)
manifests/     report inventory and metadata
labels/        trusted labels or clinician-reviewed ground truth
```

## File naming

Use a stable study identifier, not a patient name:

```text
ONC-0001-report-001.pdf
ONC-0001-report-002.png
```

The current pipeline does not require reports to exist. Reports become
necessary when testing parser integration and building the labelled dataset.
