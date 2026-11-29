from ultralytics import YOLO
from pathlib import Path

# Dataset configuration
DATA = Path(
    "data/raw/Accident detection model.v2i.yolov8/data_fixed.yaml"
).resolve()

# Models to compare
MODELS = {
    "Old Model": "ml-service/models/accident_best.pt",
    "New Model": "ml-service/models/accident_test/weights/best.pt"
}

# Check dataset existence
if not DATA.exists():
    raise FileNotFoundError(f"Dataset not found: {DATA}")

# Check model existence
for name, model_path in MODELS.items():
    if not Path(model_path).exists():
        raise FileNotFoundError(f"{name} not found: {model_path}")

# Evaluate models one by one
for name, model_path in MODELS.items():

    print(f"\n========== {name} ==========")

    # Load model
    model = YOLO(model_path)

    # Evaluate model
    metrics = model.val(
        data=str(DATA),
        imgsz=960,
        batch=8,
        device=0,
        workers=0
    )

    # Display results
    print("\n========== MODEL RESULTS ==========")

    print(f"Precision:  {metrics.box.mp:.4f}")
    print(f"Recall:     {metrics.box.mr:.4f}")
    print(f"mAP50:      {metrics.box.map50:.4f}")
    print(f"mAP50-95:   {metrics.box.map:.4f}")

    print("============================================")
