from pathlib import Path

files = [
    Path("data/raw/Accident detection model.v2i.yolov8/data_fixed.yaml"),
    Path("data/raw/archive2.0/trafic_data/data_fixed.yaml"),
    Path("data/processed/vehicle_7cls/data.yaml"),
]
for y in files:
    if not y.exists():
        print("missing:", y)
        continue
    lines = y.read_text().splitlines()
    lines = ["path: " + y.parent.resolve().as_posix() if l.startswith("path:") else l for l in lines]
    y.write_text("\n".join(lines) + "\n")
    print("fixed:", y)