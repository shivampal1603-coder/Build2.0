import shutil
from pathlib import Path

SRC = Path("data/raw/archive2.0/trafic_data")
DST = Path("data/processed/vehicle_7cls")

NAMES = ["car", "van", "truck", "bus", "motorbike", "auto_rickshaw", "non_motorised"]
GROUPS = {
    0: [5, 15, 16, 12],        # car, suv, taxi, policecar
    1: [19, 9, 0, 11, 7],      # van, minivan, ambulance, pickup, human hauler
    2: [18, 6, 1],             # truck, garbagevan, army vehicle
    3: [4, 8],                 # bus, minibus
    4: [10, 14],               # motorbike, scooter
    5: [2, 17],                # auto rickshaw, three wheelers -CNG-
    6: [3, 13, 20],            # bicycle, rickshaw, wheelbarrow
}
MAP = {old: new for new, olds in GROUPS.items() for old in olds}

for split in ["train", "valid"]:
    (DST / split / "images").mkdir(parents=True, exist_ok=True)
    (DST / split / "labels").mkdir(parents=True, exist_ok=True)
    counts = [0] * len(NAMES)
    n = 0
    for img in (SRC / split / "images").iterdir():
        if img.suffix.lower() not in {".jpg", ".jpeg", ".png"}:
            continue
        shutil.copy(img, DST / split / "images" / img.name)
        lf = SRC / split / "labels" / (img.stem + ".txt")
        out = []
        if lf.exists():
            for line in lf.read_text().splitlines():
                p = line.split()
                if len(p) >= 5 and int(p[0]) in MAP:
                    new = MAP[int(p[0])]
                    counts[new] += 1
                    out.append(" ".join([str(new)] + p[1:5]))
        (DST / split / "labels" / (img.stem + ".txt")).write_text("\n".join(out) + ("\n" if out else ""))
        n += 1
    print(split, n, "images | boxes per class:", dict(zip(NAMES, counts)))

(DST / "data.yaml").write_text(
    f"path: {DST.resolve().as_posix()}\ntrain: train/images\nval: valid/images\n"
    f"nc: {len(NAMES)}\nnames: {NAMES}\n")
print("done ->", DST)