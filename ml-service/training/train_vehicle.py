from ultralytics import YOLO
from pathlib import Path

DATA = Path("data/processed/vehicle_7cls/data.yaml").resolve()

model = YOLO("yolov8s.pt")
model.train(
    data=str(DATA),
    epochs=40, imgsz=640, batch=8, patience=10,
    workers=0, device=0,
    project=str(Path("ml-service/models").resolve()),
    name="vehicle_yolo",
)