# CT lung-cancer demonstration pipeline

This pipeline is independent of the downloaded Xception repository. It reads the
extracted CT image archive and creates two models:

1. `binary`: benign/normal versus malignant
2. `cancer_type`: normal, adenocarcinoma, large-cell carcinoma, or squamous-cell carcinoma

Generic `Malignant cases` images are included only in the binary task. They are not
assigned to a specific histology. Generic `Bengin/Benign cases` images are mapped to
the benign side of the binary task.

The images are 2D JPG/PNG files. This is a slice/image classifier, not a complete
3D DICOM-study or patient-level diagnostic model.

## Setup

```powershell
pip install -r early-detection/ct-lung-cancer/requirements.txt
```

## Build the manifest

```powershell
python early-detection/ct-lung-cancer/prepare_dataset.py
```

## Train

```powershell
python early-detection/ct-lung-cancer/train.py --task binary --epochs 15
python early-detection/ct-lung-cancer/train.py --task cancer_type --epochs 20
```

Models are saved under `ml-models/ct-lung-cancer/`.

