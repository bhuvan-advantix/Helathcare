# Synthetic oncology training data

This CSV is generated for demonstration and pipeline testing. It is not a
clinical dataset and must not be presented as patient-derived ground truth.

The rows represent structured scenarios for six cancer types: gastric, breast,
lung, colorectal, prostate, and kidney. The dataset includes confirmed,
suspicious, and no-evidence scenarios, with pathology and laboratory fields.

The targets are `cancer_status`, `current_disease_state`, and `risk_category`.
Patient reports will be generated separately from these structured records.
