from ultralytics import YOLO
from pathlib import Path

DATA = Path("data/raw/Accident detection model.v2i.yolov8/data_fixed.yaml").resolve()

model = YOLO("yolov8n.pt")
model.train(
    data=str(DATA),
    epochs=1,
    fraction=0.05,
    imgsz=640,
    batch=8,
    workers=0,
    project=str(Path("ml-service/models").resolve()),
    name="accident_test",
)