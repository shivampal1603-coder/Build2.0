import csv, time
import cv2
from ultralytics import YOLO
from pathlib import Path

model = YOLO("ml-service/models/accident_best.pt")
CONF = 0.5
STRIDE = 3                       # use every 3rd frame, about 3x faster

videos = sorted(Path("data/raw/archive3.0").rglob("*.mp4"), key=lambda p: p.name)
print("videos found:", len(videos), flush=True)
rows = []

for v in videos:
    cap = cv2.VideoCapture(str(v))
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); fps = cap.get(cv2.CAP_PROP_FPS) or 25
    cap.release()
    print(f"{v.name}: {total} frames (~{total/fps:.0f}s) ...", end=" ", flush=True)
    t0 = time.time(); frames = hits = 0; confs = []
    for r in model.predict(source=str(v), conf=CONF, stream=True, verbose=False,
                           vid_stride=STRIDE, save=False):
        frames += 1
        if len(r.boxes):
            hits += 1
            confs += [round(float(c), 2) for c in r.boxes.conf]
    print(f"{hits}/{frames} flagged, max conf {max(confs) if confs else '-'}, {time.time()-t0:.0f}s", flush=True)
    rows.append([v.name, total, frames, hits, max(confs) if confs else ""])

with open("data/processed/video_summary.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["video", "total_frames", "checked", "flagged", "max_conf"]); w.writerows(rows)
print("saved data/processed/video_summary.csv")