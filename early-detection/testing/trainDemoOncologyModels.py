"""Train transparent, structured demo classifiers.

This trains three independent classifiers from the generated structured CSV:
 cancer_status, current_disease_state, and risk_category.
It is intentionally separate from report parsing and LLM explanation.
"""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler


ROOT = Path(__file__).resolve().parents[2]
DATA_PATH = ROOT / "usecase" / "oncology-dataset" / "synthetic" / "synthetic_oncology_training.csv"
MODEL_DIR = ROOT / "ml-models" / "oncology-demo"

TARGETS = ["cancer_status", "current_disease_state", "risk_category"]
CATEGORICAL_FEATURES = [
    "report_type", "sex", "family_history", "smoking_status", "previous_report_exists",
    "previous_cancer_history", "previous_risk_category", "pathology_finding", "grade",
    "stage", "tnm_t", "tnm_n", "tnm_m", "metastasis_status", "biomarker_name",
    "pet_primary_site_finding", "pet_fdg_uptake", "pet_lymph_nodes",
    "pet_omental_peritoneal_spread", "pet_ascites", "pet_adrenal_findings",
    "pet_bone_findings", "pet_mediastinal_nodes",
]
NUMERIC_FEATURES = [
    "age", "bmi", "symptom_duration_days", "tumor_size_mm", "biomarker_value",
    "hemoglobin_g_dl", "white_cell_count", "platelet_count", "crp_mg_l",
    "glucose_mg_dl", "creatinine_mg_dl", "pet_fdg_uptake_numeric",
]


def add_numeric_pet_feature(frame: pd.DataFrame) -> pd.DataFrame:
    result = frame.copy()
    result["pet_fdg_uptake_numeric"] = result["pet_fdg_uptake"].map(
        {"physiologic_or_low": 0.5, "mild_or_indeterminate": 1.5, "moderate": 3.0, "high": 7.0}
    )
    for column in NUMERIC_FEATURES:
        result[column] = pd.to_numeric(result[column], errors="coerce")
    return result


def make_pipeline() -> Pipeline:
    categorical = Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("one_hot", OneHotEncoder(handle_unknown="ignore")),
    ])
    numeric = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scale", StandardScaler()),
    ])
    features = ColumnTransformer([
        ("categorical", categorical, CATEGORICAL_FEATURES),
        ("numeric", numeric, NUMERIC_FEATURES),
    ])
    return Pipeline([
        ("features", features),
        ("classifier", LogisticRegression(max_iter=1500, class_weight="balanced")),
    ])


def main() -> None:
    frame = add_numeric_pet_feature(pd.read_csv(DATA_PATH))
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    metrics: dict[str, object] = {"data_path": str(DATA_PATH), "targets": {}}

    train = frame[frame["data_split"] == "train"]
    validation = frame[frame["data_split"] == "validation"]
    test = frame[frame["data_split"] == "test"]

    feature_columns = CATEGORICAL_FEATURES + NUMERIC_FEATURES
    for target in TARGETS:
        pipeline = make_pipeline()
        pipeline.fit(train[feature_columns], train[target])
        target_metrics: dict[str, object] = {}
        for split_name, split in [("validation", validation), ("test", test)]:
            predictions = pipeline.predict(split[feature_columns])
            target_metrics[split_name] = classification_report(
                split[target], predictions, output_dict=True, zero_division=0
            )
        joblib.dump(pipeline, MODEL_DIR / f"{target}.joblib")
        metrics["targets"][target] = target_metrics

    metadata = {
        "model_type": "TF-IDF-free structured baseline: one-hot categorical + logistic regression",
        "targets": TARGETS,
        "feature_columns": feature_columns,
        "split_counts": {name: int(len(split)) for name, split in [
            ("train", train), ("validation", validation), ("test", test)
        ]},
        "result_mode": "AI_TEST_RESULT",
        "data_origin": "demo",
        "clinical_use": "not approved",
    }
    (MODEL_DIR / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    (MODEL_DIR / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps({"models": TARGETS, "output": str(MODEL_DIR), "split_counts": metadata["split_counts"]}, indent=2))


if __name__ == "__main__":
    main()
