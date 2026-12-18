"""Create a normalized manifest from the supplied CT image archive."""

from __future__ import annotations

import csv
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SOURCE_ROOT = ROOT / "usecase" / "lung-cancer-dataset" / "extracted"
OUTPUT = ROOT / "usecase" / "lung-cancer-dataset" / "manifest.csv"
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png"}


def normalize_folder(folder: str) -> tuple[str | None, str | None]:
    value = folder.lower().replace("_", " ").replace(".", " ")
    if "normal" in value or "benign" in value or "bengin" in value:
        # Keep the public class name consistent with the classifier/API. The
        # source archive uses both "normal" and the misspelled "Bengin" folder,
        # but they represent the same non-cancer class for this demo.
        return "benign", "benign"
    if "adenocarcinoma" in value:
        return "malignant", "adenocarcinoma"
    if "large" in value and "carcinoma" in value:
        return "malignant", "large_cell_carcinoma"
    if "squamous" in value and "carcinoma" in value:
        return "malignant", "squamous_cell_carcinoma"
    if "malignant" in value:
        return "malignant", None
    return None, None


def main() -> None:
    data_roots = list(SOURCE_ROOT.glob("**/Data"))
    if not data_roots:
        raise SystemExit(f"Could not find extracted Data folder under {SOURCE_ROOT}")

    rows: list[dict[str, str]] = []
    for data_root in data_roots:
        for split in ("train", "valid", "test"):
            split_root = data_root / split
            if not split_root.exists():
                continue
            for image_path in split_root.rglob("*"):
                if image_path.suffix.lower() not in IMAGE_EXTENSIONS:
                    continue
                binary_label, type_label = normalize_folder(image_path.parent.name)
                if binary_label is None:
                    continue
                rows.append({
                    "image_path": str(image_path.resolve()),
                    "split": split,
                    "source_folder": image_path.parent.name,
                    "binary_label": binary_label,
                    "type_label": type_label or "unassigned_malignant",
                    "type_eligible": "1" if type_label else "0",
                })

    if not rows:
        raise SystemExit("No supported images were found")

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(sorted(rows, key=lambda row: row["image_path"]))

    from collections import Counter
    print(f"Wrote {len(rows)} rows to {OUTPUT}")
    print("Binary labels:", dict(Counter(row["binary_label"] for row in rows)))
    print("Type labels:", dict(Counter(row["type_label"] for row in rows)))


if __name__ == "__main__":
    main()

