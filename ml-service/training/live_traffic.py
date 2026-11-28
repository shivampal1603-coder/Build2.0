import cv2, time, csv
import numpy as np
import torch
from collections import deque, Counter
from pathlib import Path
from ultralytics import YOLO

DEVICE = 0 if torch.cuda.is_available() else "cpu"

# 0 = laptop webcam | "http://<phone-ip>:8080/video" (IP Webcam app)
# or "rtsp://..." (CCTV) or "video.mp4" (a video file)
SOURCE = 0
LOW, HIGH = 5, 12            # vehicles in view: below LOW = light, above HIGH = heavy
ACC_EVERY = 3                # run the accident model every 3rd frame
ACC_CONF = 0.5
VEH_CONF = 0.25              # raise it if you see ghost boxes, lower it to find more vehicles
MAX_W = 1280                 # frames wider than this are shrunk (keeps small vehicles visible)
DAMP_STEPS = sum(0.95 ** k for k in range(1, 61))   # the trend fades out over 5 minutes

print("Using device:", torch.cuda.get_device_name(0) if DEVICE == 0 else "CPU")

veh = YOLO("ml-service/models/vehicle_yolo/weights/best.pt")
acc = YOLO("ml-service/models/accident_best.pt")
CLASS_NAMES = [veh.names[i] for i in sorted(veh.names)]

if isinstance(SOURCE, int):
    cap = cv2.VideoCapture(SOURCE, cv2.CAP_DSHOW)
else:
    cap = cv2.VideoCapture(SOURCE)
assert cap.isOpened(), "Could not open the camera or video source"

# For a video file use the video's own time; for a live camera use the real clock
is_file = isinstance(SOURCE, str) and not SOURCE.startswith(("rtsp", "http"))
fps = cap.get(cv2.CAP_PROP_FPS) or 25

log_path = Path("data/processed/traffic_log.csv")
log_path.parent.mkdir(parents=True, exist_ok=True)
log = open(log_path, "w", newline="")
w = csv.writer(log)
w.writerow(["time", "in_view", "unique_total", "level", "forecast_5min", "accident_warning"] + CLASS_NAMES)

warn_dir = Path("data/processed/warnings")
warn_dir.mkdir(parents=True, exist_ok=True)

series = deque(maxlen=60)    # one point every 5 s = last 5 minutes
acc_checks = deque()         # (time, flagged) over the last 2 s
seen_ids, frame_i = set(), 0
t_last_point = 0.0 if is_file else time.time()
forecast = None
warning = False
prev_warning = False

try:
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if frame.shape[1] > MAX_W:
            s = MAX_W / frame.shape[1]
            frame = cv2.resize(frame, None, fx=s, fy=s)
        frame_i += 1
        now = frame_i / fps if is_file else time.time()

        r = veh.track(frame, persist=True, conf=VEH_CONF, imgsz=960, iou=0.8,
                      tracker="bytetrack.yaml", verbose=False, device=DEVICE)[0]
        in_view = len(r.boxes)
        cls_ids = r.boxes.cls.int().tolist() if in_view else []
        cnt = Counter(CLASS_NAMES[i] for i in cls_ids)
        if r.boxes.id is not None:
            seen_ids.update(int(i) for i in r.boxes.id)
        img = r.plot(line_width=2, conf=False)

        if frame_i % ACC_EVERY == 0:
            a = acc.predict(frame, conf=ACC_CONF, verbose=False, device=DEVICE)[0]
            acc_checks.append((now, len(a.boxes) > 0))
            for b in a.boxes.xyxy.tolist():
                cv2.rectangle(img, (int(b[0]), int(b[1])), (int(b[2]), int(b[3])), (0, 0, 255), 3)
        while acc_checks and now - acc_checks[0][0] > 2.0:
            acc_checks.popleft()
        n = len(acc_checks)
        warning = n >= 3 and sum(f for _, f in acc_checks) / n >= 0.7

        level = "LOW" if in_view < LOW else ("MEDIUM" if in_view < HIGH else "HIGH")

        if now - t_last_point >= 5:                       # every 5 seconds
            series.append(in_view)
            t_last_point = now
            if len(series) >= 12:                         # need about 1 minute of history
                recent = np.array(list(series)[-12:])
                level_now = float(recent.mean())
                slope = float(np.polyfit(np.arange(len(recent)), recent, 1)[0])   # change per 5 s
                change = float(np.clip(slope * DAMP_STEPS, -0.5 * level_now, 0.5 * level_now))
                forecast = max(0.0, level_now + change)
            stamp = f"{int(now // 60):02d}:{int(now % 60):02d}" if is_file else time.strftime("%H:%M:%S")
            w.writerow([stamp, in_view, len(seen_ids), level,
                        "" if forecast is None else round(forecast, 1), int(warning)]
                       + [cnt.get(c, 0) for c in CLASS_NAMES])
            log.flush()

        f_txt = "collecting..." if forecast is None else f"{forecast:.0f} vehicles (trend)"
        types_txt = "  ".join(f"{c}:{cnt[c]}" for c in CLASS_NAMES if cnt[c])
        font = cv2.FONT_HERSHEY_SIMPLEX
        cv2.putText(img, f"In view: {in_view}   Total seen: {len(seen_ids)}",
                    (10, 28), font, 0.7, (255, 255, 255), 2)
        cv2.putText(img, f"Traffic: {level}   Forecast 5 min: {f_txt}",
                    (10, 58), font, 0.7, (0, 255, 255), 2)
        cv2.putText(img, types_txt, (10, 86), font, 0.6, (0, 255, 0), 2)
        if warning:
            cv2.putText(img, "POSSIBLE ACCIDENT", (10, 122), font, 1.0, (0, 0, 255), 3)
            if not prev_warning:
                cv2.imwrite(str(warn_dir / f"warning_frame{frame_i}.jpg"), img)
        prev_warning = warning
        cv2.imshow("TrafficSense (press q to quit)", img)
        if cv2.waitKey(1) & 0xFF == ord("q"):
            break
finally:
    cap.release()
    log.close()
    cv2.destroyAllWindows()
    print("frames processed:", frame_i)
    print("log saved to", log_path)