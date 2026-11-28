import hashlib, shutil
from pathlib import Path

RAW = Path("data/raw")
TRASH = RAW / "_removed"          # nothing is deleted, only moved here
IMG_EXT = {".jpg", ".jpeg", ".png"}

def splits(root):
    out = {}
    for s in ["train", "valid", "val", "test"]:
        a = (root / s / "images", root / s / "labels")
        b = (root / "images" / s, root / "labels" / s)
        if a[0].exists(): out[s] = a
        elif b[0].exists(): out[s] = b
    return out

def md5(f):
    return hashlib.md5(f.read_bytes()).hexdigest()

def remove_cross_split_duplicates(root):
    """Keeps the image in the earliest split (train first), moves later copies."""
    sp = splits(root)
    seen = set()
    for s in ["train", "valid", "val", "test"]:
        if s not in sp: continue
        imgs, lbls = sp[s]
        here, moved = set(), 0
        for f in list(imgs.iterdir()):
            if f.suffix.lower() not in IMG_EXT: continue
            h = md5(f)
            if h in seen:
                dest = TRASH / root.name / s
                dest.mkdir(parents=True, exist_ok=True)
                shutil.move(str(f), dest / f.name)
                lf = lbls / (f.stem + ".txt")
                if lf.exists(): shutil.move(str(lf), dest / lf.name)
                moved += 1
            else:
                here.add(h)
        seen |= here
        print(f"{root.name}/{s}: moved {moved} duplicate images")

def fix_labels(root, nc):
    """Removes label lines with invalid class ids or zero-size / out-of-range boxes."""
    for s, (imgs, lbls) in splits(root).items():
        if not lbls.exists(): continue
        changed = removed = 0
        for lf in lbls.glob("*.txt"):
            lines = [l for l in lf.read_text().splitlines() if l.strip()]
            good = []
            for l in lines:
                p = l.split()
                try:
                    c = int(p[0]); x, y, w, h = map(float, p[1:5])
                    ok = (len(p) >= 5 and 0 <= c < nc and 0 <= x <= 1 and
                          0 <= y <= 1 and 0 < w <= 1 and 0 < h <= 1)
                except Exception:
                    ok = False
                if ok: good.append(l)
            if len(good) != len(lines):
                bk = TRASH / "label_backups" / root.name / s
                bk.mkdir(parents=True, exist_ok=True)
                shutil.copy(lf, bk / lf.name)           # backup of the original
                lf.write_text("\n".join(good) + ("\n" if good else ""))
                changed += 1
                removed += len(lines) - len(good)
        print(f"{root.name}/{s}: fixed {changed} label files, removed {removed} bad lines")

acc = RAW / "Accident detection model.v2i.yolov8"
remove_cross_split_duplicates(acc)
fix_labels(acc, 1)

fix_labels(RAW / "archive2.0" / "trafic_data", 21)
fix_labels(RAW / "archive3.0" / "Traffic Dataset", 7)   # its test folder is left alone and ignored