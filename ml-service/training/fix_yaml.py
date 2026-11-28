from pathlib import Path

RAW = Path("data/raw").resolve()

def make_yaml(root, names, out_name="data_fixed.yaml"):
    root = Path(root)
    train = "train/images"
    val = "valid/images" if (root / "valid/images").exists() else "val/images"
    assert (root / train).exists(), f"missing {root/train}"
    assert (root / val).exists(), f"missing {root/val}"
    lines = [
        f"path: {root.as_posix()}",
        f"train: {train}",
        f"val: {val}",
    ]
    if (root / "test/images").exists():
        lines.append("test: test/images")
    lines.append(f"nc: {len(names)}")
    lines.append("names: " + str(names))
    (root / out_name).write_text("\n".join(lines) + "\n")
    print("wrote", root / out_name)

make_yaml(RAW / "Accident detection model.v2i.yolov8", ["Accident"])

make_yaml(RAW / "archive2.0" / "trafic_data", [
    'ambulance', 'army vehicle', 'auto rickshaw', 'bicycle', 'bus', 'car',
    'garbagevan', 'human hauler', 'minibus', 'minivan', 'motorbike', 'pickup',
    'policecar', 'rickshaw', 'scooter', 'suv', 'taxi',
    'three wheelers -CNG-', 'truck', 'van', 'wheelbarrow'])