import sys, time, csv
from datetime import datetime, timedelta
import cv2
import torch
from collections import deque, Counter
from pathlib import Path
from ultralytics import YOLO

sys.path.insert(0, "ml-service")
from app.ml.congestion import CongestionForecaster

DEVICE = 0 if torch.cuda.is_available() else "cpu"

# 0 = laptop webcam | "http://<phone-ip>:8080/video" (IP Webcam app)
# or "rtsp://..." (CCTV) or "video.mp4" (a video file)
SOURCE = "data/raw/archive3.0/Traffic Dataset/images/test/Video11.mp4"
LOW, HIGH = 16, 22           # vehicles in view: below LOW = light, above HIGH = heavy
ACC_EVERY = 3                # run the accident model every 3rd frame
ACC_CONF = 0.5
VEH_CONF = 0.25              # raise it if you see ghost boxes, lower it to find more vehicles
MAX_W = 1280                 # frames wider than this are shrunk (keeps small vehicles visible)

# Forecast settings
SECONDS_PER_READING = 5      # DEMO: every 5 s of video counts as one 5-minute reading (1 s = 1 min)
SIM_START = "16:30"          # demo clock start time, or None to start at the current time
CAM_PEAK = 20                # vehicles in view that count as a busy hour for this camera
RAIN_MM = 0.0                # rain in mm per hour (try 6 to see the effect of rain)

print("Using device:", torch.cuda.get_device_name(0) if DEVICE == 0 else "CPU")

veh = YOLO("ml-service/models/vehicle_yolo/weights/best.pt")
acc = YOLO("ml-service/models/accident_best.pt")
CLASS_NAMES = [veh.names[i] for i in sorted(veh.names)]
fc = CongestionForecaster(cam_peak=CAM_PEAK)

def level_of(n):
    return "LOW" if n < LOW else ("MEDIUM" if n < HIGH else "HIGH")

ORDER = {"LOW": 0, "MEDIUM": 1, "HIGH": 2}

today = datetime.now().replace(second=0, microsecond=0)
if SIM_START:
    hh, mm = SIM_START.split(":")
    sim0 = today.replace(hour=int(hh), minute=int(mm))
else:
    sim0 = today
sim_time = sim0

if isinstance(SOURCE, int):
    cap = cv2.VideoCapture(SOURCE, cv2.CAP_DSHOW)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
else:
    cap = cv2.VideoCapture(SOURCE)
assert cap.isOpened(), "Could not open the camera or video source"

# For a video file use the video's own time; for a live camera use the real clock
is_file = isinstance(SOURCE, str) and not SOURCE.startswith(("rtsp", "http"))
fps = cap.get(cv2.CAP_PROP_FPS) or 25
t_start = time.time()

log_path = Path("data/processed/traffic_log.csv")
log_path.parent.mkdir(parents=True, exist_ok=True)
log = open(log_path, "w", newline="")
w = csv.writer(log)
w.writerow(["demo_time", "in_view_avg", "unique_total", "level", "forecast_30min",
            "forecast_level", "event", "accident_warning"] + CLASS_NAMES)

warn_dir = Path("data/processed/warnings")
warn_dir.mkdir(parents=True, exist_ok=True)

acc_checks = deque()         # (time, flagged) over the last 2 s
seen_ids, frame_i = set(), 0
bin_idx, bin_sum, bin_n = 0, 0, 0
forecast, fc_level, event_info, alert_msg = None, "-", None, ""
now_avg, now_level = 0.0, "-"          # smoothed current traffic: average of the last 3 readings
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
        now = frame_i / fps if is_file else time.time() - t_start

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

        bin_sum += in_view
        bin_n += 1
        cur_bin = int(now // SECONDS_PER_READING)
        if cur_bin > bin_idx:                              # one 5-minute reading is complete
            reading = bin_sum / max(bin_n, 1)
            fc.add_reading(reading)
            bin_idx, bin_sum, bin_n = cur_bin, 0, 0
            sim_time = sim0 + timedelta(minutes=5 * bin_idx)
            recent = fc.history[-3:]
            now_avg = sum(recent) / len(recent)
            now_level = level_of(now_avg)
            if fc.ready():
                forecast, event_info = fc.forecast(sim_time, rain=RAIN_MM, accident=int(warning))
                fc_level = level_of(forecast)
                if ORDER[fc_level] > ORDER[now_level] or forecast > 1.25 * max(now_avg, 1):
                    alert_msg = "ALERT: congestion expected within 30 min"
                elif ORDER[fc_level] < ORDER[now_level] and forecast < 0.8 * now_avg:
                    alert_msg = "Traffic expected to ease"
                else:
                    alert_msg = ""
            if event_info is None:
                ev_text = ""
            elif event_info[1] == 0:
                ev_text = f"{event_info[0]} (active)"
            else:
                ev_text = f"{event_info[0]} in {event_info[1]} min"
            w.writerow([sim_time.strftime("%H:%M"), round(reading, 1), len(seen_ids), now_level,
                        "" if forecast is None else round(forecast, 1), fc_level, ev_text,
                        int(warning)] + [cnt.get(c, 0) for c in CLASS_NAMES])
            log.flush()

        f_txt = "collecting..." if forecast is None else f"{forecast:.0f} vehicles ({fc_level})"
        types_txt = "  ".join(f"{c}:{cnt[c]}" for c in CLASS_NAMES if cnt[c])
        font = cv2.FONT_HERSHEY_SIMPLEX
        panel = img.copy()
        cv2.rectangle(panel, (0, 0), (840, 215), (0, 0, 0), -1)
        img = cv2.addWeighted(panel, 0.6, img, 0.4, 0)
        cv2.putText(img, f"In view: {in_view}   Total seen: {len(seen_ids)}",
                    (10, 28), font, 0.7, (255, 255, 255), 2)
        avg_txt = "" if now_level == "-" else f" (avg {now_avg:.0f})"
        cv2.putText(img, f"Traffic now: {now_level}{avg_txt}   Demo clock: {sim_time:%H:%M}",
                    (10, 58), font, 0.7, (0, 255, 255), 2)
        cv2.putText(img, f"Forecast +30 min: {f_txt}", (10, 88), font, 0.7, (0, 255, 255), 2)
        cv2.putText(img, types_txt, (10, 116), font, 0.6, (0, 255, 0), 2)
        y_text = 146
        if event_info is not None:
            if event_info[1] == 0:
                when = "now"
            elif event_info[1] <= 30:
                when = f"in {event_info[1]} min, expect heavier traffic"
            else:
                when = f"in {event_info[1]} min"
            cv2.putText(img, f"Event: {event_info[0]} {when}", (10, y_text), font, 0.7, (255, 200, 0), 2)
            y_text += 30
        if alert_msg:
            cv2.putText(img, alert_msg, (10, y_text), font, 0.7, (0, 165, 255), 2)
            y_text += 30
        if warning:
            cv2.putText(img, "POSSIBLE ACCIDENT", (10, y_text + 8), font, 1.0, (0, 0, 255), 3)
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