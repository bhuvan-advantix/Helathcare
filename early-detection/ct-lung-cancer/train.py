"""Train a transfer-learning CT image classifier from the normalized manifest."""

from __future__ import annotations

import argparse
import json
import os
import random
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from PIL import Image
from sklearn.metrics import classification_report, confusion_matrix
from torch import nn
from torch.utils.data import DataLoader, Dataset


ROOT = Path(__file__).resolve().parents[2]
os.environ.setdefault("TORCH_HOME", str(ROOT / "ml-models" / "torch-cache"))

from torchvision import models, transforms
from tqdm import tqdm


MANIFEST = ROOT / "usecase" / "lung-cancer-dataset" / "manifest.csv"
MODEL_ROOT = ROOT / "ml-models" / "ct-lung-cancer"
IMAGE_SIZE = 224
SEED = 42


class ManifestDataset(Dataset):
    def __init__(self, frame: pd.DataFrame, label_column: str, labels: list[str], transform):
        self.frame = frame.reset_index(drop=True)
        self.label_column = label_column
        self.label_to_id = {label: index for index, label in enumerate(labels)}
        self.transform = transform

    def __len__(self):
        return len(self.frame)

    def __getitem__(self, index: int):
        row = self.frame.iloc[index]
        image = Image.open(row.image_path).convert("RGB")
        return self.transform(image), self.label_to_id[str(row[self.label_column])]


def make_model(class_count: int, device: torch.device):
    try:
        weights = models.ResNet18_Weights.DEFAULT
        model = models.resnet18(weights=weights)
        normalization = weights.transforms()
    except Exception as exc:
        print(f"Pretrained weights unavailable ({exc}); using ImageNet architecture without weights")
        model = models.resnet18(weights=None)
        normalization = transforms.Compose([
            transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ])

    for parameter in model.parameters():
        parameter.requires_grad = False
    model.fc = nn.Linear(model.fc.in_features, class_count)
    return model.to(device), normalization


def run_epoch(model, loader, loss_fn, optimizer, device, training: bool):
    model.train(training)
    total_loss = 0.0
    predictions, targets = [], []
    for images, labels in tqdm(loader, leave=False):
        images, labels = images.to(device), labels.to(device)
        with torch.set_grad_enabled(training):
            logits = model(images)
            loss = loss_fn(logits, labels)
            if training:
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
        total_loss += loss.item() * len(labels)
        predictions.extend(logits.argmax(1).detach().cpu().tolist())
        targets.extend(labels.cpu().tolist())
    accuracy = float(np.mean(np.array(predictions) == np.array(targets))) if targets else 0.0
    return total_loss / max(1, len(targets)), accuracy, targets, predictions


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--task", choices=["binary", "cancer_type"], required=True)
    parser.add_argument("--epochs", type=int, default=15)
    parser.add_argument("--batch-size", type=int, default=32)
    args = parser.parse_args()

    random.seed(SEED)
    np.random.seed(SEED)
    torch.manual_seed(SEED)
    if not MANIFEST.exists():
        raise SystemExit("Manifest not found. Run prepare_dataset.py first.")

    frame = pd.read_csv(MANIFEST)
    label_column = "binary_label" if args.task == "binary" else "type_label"
    if args.task == "cancer_type":
        frame = frame[frame.type_eligible == 1].copy()
        labels = ["benign", "adenocarcinoma", "large_cell_carcinoma", "squamous_cell_carcinoma"]
    else:
        labels = ["benign", "malignant"]

    frame = frame[frame[label_column].isin(labels)].copy()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Task={args.task}; device={device}; rows={len(frame)}")
    if device.type == "cpu":
        print("WARNING: CUDA is unavailable; training will use CPU.")

    train_transform = transforms.Compose([
        transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
        transforms.RandomHorizontalFlip(),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    eval_transform = transforms.Compose([
        transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    train = frame[frame.split == "train"]
    valid = frame[frame.split == "valid"]
    test = frame[frame.split == "test"]
    train_ds = ManifestDataset(train, label_column, labels, train_transform)
    valid_ds = ManifestDataset(valid, label_column, labels, eval_transform)
    test_ds = ManifestDataset(test, label_column, labels, eval_transform)
    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, num_workers=0)
    valid_loader = DataLoader(valid_ds, batch_size=args.batch_size, shuffle=False, num_workers=0)
    test_loader = DataLoader(test_ds, batch_size=args.batch_size, shuffle=False, num_workers=0)

    model, _ = make_model(len(labels), device)
    optimizer = torch.optim.Adam(model.fc.parameters(), lr=1e-3)
    loss_fn = nn.CrossEntropyLoss()
    best_valid = -1.0
    MODEL_ROOT.mkdir(parents=True, exist_ok=True)
    checkpoint_path = MODEL_ROOT / f"{args.task}.pt"

    for epoch in range(args.epochs):
        train_loss, train_acc, _, _ = run_epoch(model, train_loader, loss_fn, optimizer, device, True)
        valid_loss, valid_acc, _, _ = run_epoch(model, valid_loader, loss_fn, optimizer, device, False)
        print(f"epoch {epoch + 1}/{args.epochs}: train_acc={train_acc:.4f} valid_acc={valid_acc:.4f}")
        if valid_acc > best_valid:
            best_valid = valid_acc
            torch.save({"state_dict": model.state_dict(), "labels": labels, "task": args.task}, checkpoint_path)

    checkpoint = torch.load(checkpoint_path, map_location=device, weights_only=False)
    model.load_state_dict(checkpoint["state_dict"])
    test_loss, test_acc, targets, predictions = run_epoch(model, test_loader, loss_fn, optimizer, device, False)
    metrics = {
        "task": args.task,
        "device": str(device),
        "labels": labels,
        "train_rows": len(train),
        "validation_rows": len(valid),
        "test_rows": len(test),
        "test_accuracy": test_acc,
        "classification_report": classification_report(
            targets, predictions, labels=list(range(len(labels))), target_names=labels,
            output_dict=True, zero_division=0
        ),
        "confusion_matrix": confusion_matrix(targets, predictions, labels=list(range(len(labels)))).tolist(),
        "clinical_use": "not approved",
    }
    (MODEL_ROOT / f"{args.task}_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps({"checkpoint": str(checkpoint_path), "test_accuracy": test_acc}, indent=2))


if __name__ == "__main__":
    main()

