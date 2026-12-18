# Local oncology ML service

Start from the repository root:

```powershell
python -m uvicorn main:app --app-dir ml-service --host 127.0.0.1 --port 8000
```

The website calls `POST http://127.0.0.1:8000/predict`. Set `ML_SERVICE_URL` if the
service is hosted elsewhere. The service expects structured fields from the parser;
PDF/image extraction remains the responsibility of the existing upload pipeline.

The CT demo endpoint is `POST /predict-ct` and accepts one JPG or PNG 2D CT image
slice. It returns both benign/malignant and cancer-type probabilities.
