from ultralytics import YOLO
from pathlib import Path

DATA = Path("data/raw/Accident detection model.v2i.yolov8/data_fixed.yaml").resolve()

if not DATA.exists():
    raise FileNotFoundError(f"Dataset YAML not found: {DATA}")

model = YOLO("yolov8n.pt")
model.train(
    data=str(DATA),
    epochs=100,
    imgsz=960,
    batch=8,
    patience=20,
    device=0,
    workers=0,
    project=str(Path("ml-service/models").resolve()),
    name="accident_test",
)