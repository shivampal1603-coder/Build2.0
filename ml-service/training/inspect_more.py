from pathlib import Path
import hashlib

RAW = Path("data/raw")

# 1. class names in the YOLO datasets
for y in RAW.rglob("*.yaml"):
    print("\n---", y.relative_to(RAW))
    print(y.read_text()[:600])

# 2. class folders inside trafficnet (both copies)
for name in ["archive", "archive4.0"]:
    base = RAW / name / "trafficnet_dataset_v1"
    print("\n---", name)
    for sub in sorted(p for p in base.rglob("*") if p.is_dir()):
        n = sum(1 for f in sub.iterdir() if f.is_file())
        if n:
            print(f"  {sub.relative_to(base)}: {n}")

# 3. are the two copies identical?
def digest(folder):
    h = hashlib.md5()
    for f in sorted(folder.rglob("*.jpg")):
        h.update(f.read_bytes())
    return h.hexdigest()

a = digest(RAW / "archive" / "trafficnet_dataset_v1")
b = digest(RAW / "archive4.0" / "trafficnet_dataset_v1")
print("\nIdentical copies:", a == b)

# 4. what is in archive3.0
base = RAW / "archive3.0" / "Traffic Dataset"
for sub in sorted(p for p in base.rglob("*") if p.is_dir()):
    n = sum(1 for f in sub.iterdir() if f.is_file())
    print(f"archive3.0/{sub.relative_to(base)}: {n}")
txts = list(base.rglob("*.txt"))[:1]
if txts:
    print("\nSample label:", txts[0].name, "->", txts[0].read_text()[:120])