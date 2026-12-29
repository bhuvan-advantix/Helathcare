"""Local inference service for oncology and CT demonstration classifiers.

This service consumes structured features produced by the report-extraction layer.
It does not read PDFs or images and it is not a clinically validated model.
"""

import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from PIL import Image
import io
import torch
from torchvision import models, transforms
from pydantic import BaseModel, Field


ROOT = Path(__file__).resolve().parents[1]
MODEL_DIR = ROOT / "ml-models" / "oncology-demo"
TARGETS = ["cancer_status", "current_disease_state", "risk_category"]
MODELS = {target: joblib.load(MODEL_DIR / f"{target}.joblib") for target in TARGETS}
FEATURE_COLUMNS = [
    "report_type", "sex", "family_history", "smoking_status", "previous_report_exists",
    "previous_cancer_history", "previous_risk_category", "pathology_finding", "grade",
    "stage", "tnm_t", "tnm_n", "tnm_m", "metastasis_status", "biomarker_name",
    "pet_primary_site_finding", "pet_fdg_uptake", "pet_lymph_nodes",
    "pet_omental_peritoneal_spread", "pet_ascites", "pet_adrenal_findings",
    "pet_bone_findings", "pet_mediastinal_nodes", "age", "bmi", "symptom_duration_days",
    "tumor_size_mm", "biomarker_value", "hemoglobin_g_dl", "white_cell_count",
    "platelet_count", "crp_mg_l", "glucose_mg_dl", "creatinine_mg_dl",
    "pet_fdg_uptake_numeric",
]
NUMERIC_COLUMNS = {
    "age", "bmi", "symptom_duration_days", "tumor_size_mm", "biomarker_value",
    "hemoglobin_g_dl", "white_cell_count", "platelet_count", "crp_mg_l",
    "glucose_mg_dl", "creatinine_mg_dl", "pet_fdg_uptake_numeric",
}


class PredictionRequest(BaseModel):
    features: dict[str, Any] = Field(default_factory=dict)
    source_report_id: str | None = None


def normalize_features(features: dict[str, Any]) -> pd.DataFrame:
    # Unknown/missing fields are intentionally allowed; the trained pipelines impute them.
    normalized = {column: features.get(column, None if column in NUMERIC_COLUMNS else "unknown")
                  for column in FEATURE_COLUMNS}
    frame = pd.DataFrame([normalized])
    return frame


def predict_one(model: Any, frame: pd.DataFrame) -> dict[str, Any]:
    prediction = str(model.predict(frame)[0])
    result: dict[str, Any] = {"label": prediction}
    if hasattr(model, "predict_proba"):
        probabilities = model.predict_proba(frame)[0]
        classes = model.classes_
        result["probabilities"] = {
            str(label): round(float(probability), 4)
            for label, probability in zip(classes, probabilities)
        }
        result["confidence"] = round(float(max(probabilities)), 4)
    return result


app = FastAPI(title="Oncology AI Test Model", version="0.1.0")

CT_MODEL_DIR = ROOT / "ml-models" / "ct-lung-cancer"
CT_LABELS = {
    "binary": ["benign", "malignant"],
    "cancer_type": ["benign", "adenocarcinoma", "large_cell_carcinoma", "squamous_cell_carcinoma"],
}
CT_DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
CT_TRANSFORM = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])


def load_ct_model(task: str):
    checkpoint_path = CT_MODEL_DIR / f"{task}.pt"
    if not checkpoint_path.exists():
        return None
    model = models.resnet18(weights=None)
    model.fc = torch.nn.Linear(model.fc.in_features, len(CT_LABELS[task]))
    checkpoint = torch.load(checkpoint_path, map_location=CT_DEVICE, weights_only=False)
    model.load_state_dict(checkpoint["state_dict"])
    model.to(CT_DEVICE).eval()
    return model


CT_MODELS = {task: load_ct_model(task) for task in CT_LABELS}


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "model_status": "demo",
        "models_loaded": list(MODELS),
        "ct_models_loaded": [task for task, model in CT_MODELS.items() if model is not None],
        "device": str(CT_DEVICE),
    }


def verify_ml_key(x_ml_service_key: str | None = Header(default=None, alias="X-ML-Service-Key")) -> None:
    expected = os.environ.get("ML_SERVICE_KEY", "").strip()
    if not expected or x_ml_service_key != expected:
        raise HTTPException(status_code=401, detail="Unauthorized")


@app.post("/predict", dependencies=[Depends(verify_ml_key)])
def predict(request: PredictionRequest) -> dict[str, Any]:
    try:
        frame = normalize_features(request.features)
        predictions = {target: predict_one(model, frame) for target, model in MODELS.items()}
        return {
            "resultType": "AI_TEST_RESULT",
            "modelStatus": "demo",
            "modelName": "oncology-demo-logistic-regression",
            "modelVersion": "0.1.0",
            "sourceReportId": request.source_report_id,
            "cancerStatus": predictions["cancer_status"],
            "currentDiseaseState": predictions["current_disease_state"],
            "riskCategory": predictions["risk_category"],
            "limitations": [
                "Demonstration model trained on demo-labelled structured data.",
                "Not clinically validated and not a diagnosis.",
                "Missing or poorly extracted report fields can change the result.",
            ],
            "processedAt": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Prediction failed: {exc}") from exc


@app.post("/predict-ct", dependencies=[Depends(verify_ml_key)])
async def predict_ct(file: UploadFile = File(...)) -> dict[str, Any]:
    """Predict one JPG/PNG CT image slice using the locally trained checkpoints."""
    if file.content_type not in {"image/jpeg", "image/png"}:
        raise HTTPException(status_code=415, detail="Only JPG and PNG CT images are supported")
    if CT_MODELS["binary"] is None or CT_MODELS["cancer_type"] is None:
        raise HTTPException(status_code=503, detail="CT models are not loaded")
    try:
        payload = await file.read()
        if len(payload) > 15 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Image must be 15 MB or smaller")
        image = Image.open(io.BytesIO(payload)).convert("RGB")
        tensor = CT_TRANSFORM(image).unsqueeze(0).to(CT_DEVICE)
        with torch.inference_mode():
            binary_logits = CT_MODELS["binary"](tensor)
            type_logits = CT_MODELS["cancer_type"](tensor)
        binary_probabilities = torch.softmax(binary_logits, dim=1)[0].cpu().tolist()
        type_probabilities = torch.softmax(type_logits, dim=1)[0].cpu().tolist()

        def result(labels: list[str], values: list[float]) -> dict[str, Any]:
            index = int(max(range(len(values)), key=lambda item: values[item]))
            return {
                "label": labels[index],
                "confidence": round(float(values[index]), 4),
                "probabilities": {label: round(float(value), 4) for label, value in zip(labels, values)},
            }

        binary_prediction = result(CT_LABELS["binary"], binary_probabilities)
        type_prediction = result(CT_LABELS["cancer_type"], type_probabilities)
        # Do not expose a cancer subtype when the binary model predicts the
        # image is benign. This prevents contradictory demo output.
        if binary_prediction["label"] == "benign":
            binary_prediction = {
                **binary_prediction,
                "label": "no_suspicious_finding",
            }
            type_prediction = {
                "label": "not_applicable",
                "confidence": 0.0,
                "probabilities": {},
            }

        return {
            "resultType": "AI_CT_TEST_RESULT",
            "modelStatus": "demo",
            "modelName": "ct-lung-cancer-resnet18-transfer-learning",
            "modelVersion": "0.1.0",
            "fileName": file.filename,
            "binaryPrediction": binary_prediction,
            "cancerTypePrediction": type_prediction,
            "device": str(CT_DEVICE),
            "limitations": [
                "This model predicts one 2D image slice, not a complete 3D CT study.",
                "Demonstration model trained on a small labelled image archive.",
                "Not clinically validated and not a diagnosis.",
            ],
            "processedAt": datetime.now(timezone.utc).isoformat(),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"CT prediction failed: {exc}") from exc

