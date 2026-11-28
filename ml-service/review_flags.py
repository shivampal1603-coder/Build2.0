import cv2
from ultralytics import YOLO
from pathlib import Path

model = YOLO("ml-service/models/accident_best.pt")
CONF = 0.5
names = ["Video16.mp4", "Video17.mp4", "Video10.mp4", "Video13.mp4"]
out = Path("data/processed/review"); out.mkdir(parents=True, exist_ok=True)

for n in names:
    v = next(Path("data/raw/archive3.0").rglob(n))
    cap = cv2.VideoCapture(str(v))
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    W, H = int(cap.get(3)), int(cap.get(4))
    writer = cv2.VideoWriter(str(out / n), cv2.VideoWriter_fourcc(*"mp4v"), fps, (W, H))
    i = run = best = 0; flagged = []
    while True:
        ok, frame = cap.read()
        if not ok: break
        r = model.predict(frame, conf=CONF, verbose=False)[0]
        if len(r.boxes):
            flagged.append(i); run += 1; best = max(best, run)
        else:
            run = 0
        writer.write(r.plot())
        i += 1
    cap.release(); writer.release()
    secs = [round(f / fps, 1) for f in flagged[:8]]
    print(f"{n}: flagged {len(flagged)}/{i} frames, longest unbroken run = {best} frames, first flagged at seconds {secs}")
print("watch the videos in", out)