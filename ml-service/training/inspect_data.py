from pathlib import Path
from collections import Counter
import pandas as pd

RAW = Path("data/raw")
IMG = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
VID = {".mp4", ".avi", ".mov", ".mkv"}

for folder in sorted(p for p in RAW.iterdir() if p.is_dir()):
    files = [f for f in folder.rglob("*") if f.is_file()]
    exts = Counter(f.suffix.lower() for f in files)
    print("=" * 70)
    print(folder.name, "->", len(files), "files")
    print("  types:", dict(exts.most_common(8)))

    # top-level subfolders with counts
    for sub in sorted(p for p in folder.iterdir() if p.is_dir())[:8]:
        n = sum(1 for f in sub.rglob("*") if f.is_file())
        print(f"  [dir] {sub.name}: {n} files")

    # peek into CSV files
    for csv in [f for f in files if f.suffix.lower() == ".csv"][:2]:
        try:
            df = pd.read_csv(csv, nrows=3)
            print(f"  [csv] {csv.name}: columns = {list(df.columns)[:12]}")
        except Exception as e:
            print(f"  [csv] {csv.name}: could not read ({e})")

    print("  images:", sum(1 for f in files if f.suffix.lower() in IMG),
          "| videos:", sum(1 for f in files if f.suffix.lower() in VID),
          "| label files (.txt/.xml/.json):",
          sum(1 for f in files if f.suffix.lower() in {".txt", ".xml", ".json"}))