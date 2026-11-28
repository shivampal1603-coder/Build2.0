import hashlib
from pathlib import Path
from collections import Counter, defaultdict
from PIL import Image

IMG_EXT = {".jpg", ".jpeg", ".png"}

def find_splits(root):
    out = {}
    for s in ["train", "valid", "val", "test"]:
        a = (root / s / "images", root / s / "labels")
        b = (root / "images" / s, root / "labels" / s)
        if a[0].exists(): out[s] = a
        elif b[0].exists(): out[s] = b
    return out

def check(root, nc):
    root = Path(root)
    splits = find_splits(root)
    print("\n" + "=" * 60, f"\n{root.name} | splits: {list(splits)}")
    hashes = defaultdict(list)
    for split, (imgs, lbls) in splits.items():
        files = [f for f in imgs.iterdir() if f.suffix.lower() in IMG_EXT]
        corrupt = no_label = empty = 0
        bad = []
        classes = Counter()
        for f in files:
            try:
                with Image.open(f) as im: im.verify()
            except Exception:
                corrupt += 1; continue
            hashes[hashlib.md5(f.read_bytes()).hexdigest()].append((split, f.name))
            if not lbls.exists(): continue
            lf = lbls / (f.stem + ".txt")
            if not lf.exists(): no_label += 1; continue
            lines = [l for l in lf.read_text().splitlines() if l.strip()]
            if not lines: empty += 1
            for l in lines:
                p = l.split()
                try:
                    c = int(p[0]); x, y, w, h = map(float, p[1:5])
                    ok = 0 <= c < nc and 0 <= x <= 1 and 0 <= y <= 1 and 0 < w <= 1 and 0 < h <= 1
                except Exception:
                    ok = False
                if ok: classes[c] += 1
                else: bad.append(f"{lf.name}: {l[:40]}")
        print(f"[{split}] images={len(files)} corrupt={corrupt} missing_label={no_label} "
              f"empty_label={empty} bad_label_lines={len(bad)}")
        if bad: print("   e.g.", bad[:3])
        print("   boxes per class:", dict(sorted(classes.items())))
    across = [v for v in hashes.values() if len({s for s, _ in v}) > 1]
    print(f"duplicates ACROSS splits: {len(across)}")
    for v in across[:3]: print("   e.g.", v)

RAW = Path("data/raw")
check(RAW / "Accident detection model.v2i.yolov8", nc=1)
check(RAW / "archive2.0" / "trafic_data", nc=21)
check(RAW / "archive3.0" / "Traffic Dataset", nc=7)