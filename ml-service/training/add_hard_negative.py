import cv2
from pathlib import Path

DST = Path("data/raw/Accident detection model.v2i.yolov8/train")
(DST / "images").mkdir(parents=True, exist_ok=True)
(DST / "labels").mkdir(parents=True, exist_ok=True)

TRAIN_VIDEOS = ["Video16.mp4", "Video12.mp4"]   # only these are used for training
STEP = 10                                        # keep every 10th frame

n = 0
for name in TRAIN_VIDEOS:
    v = next(Path("data/raw/archive3.0").rglob(name))
    cap = cv2.VideoCapture(str(v)); i = 0
    while True:
        ok, frame = cap.read()
        if not ok: break
        if i % STEP == 0:
            stem = f"neg_{v.stem}_{i:05d}"
            cv2.imwrite(str(DST / "images" / f"{stem}.jpg"), frame)
            (DST / "labels" / f"{stem}.txt").write_text("")   # empty label = no accident
            n += 1
        i += 1
    cap.release()
print("added", n, "negative frames")