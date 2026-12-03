import threading
import time
from collections import Counter, deque
from datetime import datetime, timedelta

import cv2

from app import config as cfg
from app.ml.congestion import CongestionForecaster

ORDER = {"LOW": 0, "MEDIUM": 1, "HIGH": 2}


def level_of(n):
    return "LOW" if n < cfg.LOW else ("MEDIUM" if n < cfg.HIGH else "HIGH")


class TrafficPipeline:
    """Reads the camera in a background thread, detects and counts vehicles, forecasts traffic
    and raises alerts. The web API only reads the latest state from here."""

    def __init__(self):
        self.lock = threading.Lock()
        self.stop_flag = threading.Event()
        self.thread = None
        self.jpeg_bytes = None
        self.rain_mm = 0.0
        self.alerts = deque(maxlen=50)
        self.history = deque(maxlen=120)
        self._alert_id = 0
        self.state = {
            "status": "starting", "error": None, "device": "", "demo_time": "--:--",
            "in_view": 0, "classes": {}, "now_level": "-", "now_avg": 0.0,
            "forecast": None, "forecast_level": "-", "message": "", "event": None,
            "accident_warning": False, "fps": 0.0,
            "low": cfg.LOW, "high": cfg.HIGH,
        }

    # ---------- control ----------
    def start(self):
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def stop(self):
        self.stop_flag.set()
        if self.thread:
            self.thread.join(timeout=5)

    def set_rain(self, mm):
        with self.lock:
            self.rain_mm = float(mm)

    # ---------- data for the API ----------
    def get_state(self):
        with self.lock:
            s = dict(self.state)
            s["rain_mm"] = self.rain_mm
        return s

    def get_history(self):
        with self.lock:
            return list(self.history)

    def get_alerts(self):
        with self.lock:
            return list(self.alerts)

    def get_jpeg(self):
        with self.lock:
            return self.jpeg_bytes

    def add_alert(self, kind, message):
        with self.lock:
            self._alert_id += 1
            self.alerts.appendleft({
                "id": self._alert_id, "kind": kind, "message": message,
                "demo_time": self.state["demo_time"], "wall": datetime.now().strftime("%H:%M:%S"),
            })

    def _update(self, **kw):
        with self.lock:
            self.state.update(kw)

    # ---------- main loop ----------
    def _run(self):
        try:
            import torch
            from ultralytics import YOLO
            device = 0 if torch.cuda.is_available() else "cpu"
            dev_name = torch.cuda.get_device_name(0) if device == 0 else "CPU"
            self._update(status="loading models", device=dev_name)
            veh = YOLO(cfg.VEHICLE_MODEL)
            acc = YOLO(cfg.ACCIDENT_MODEL)
            names = [veh.names[i] for i in sorted(veh.names)]
            fc = CongestionForecaster(model_path=cfg.CONGESTION_MODEL, events_path=cfg.EVENTS_FILE,
                                      cam_peak=cfg.CAM_PEAK)
            self._loop(veh, acc, names, fc, device)
        except Exception as e:                      # show the problem on the dashboard instead of crashing
            self._update(status="error", error=f"{type(e).__name__}: {e}")

    def _loop(self, veh, acc, names, fc, device):
        source = cfg.SOURCE
        if isinstance(source, int):
            cap = cv2.VideoCapture(source, cv2.CAP_DSHOW)
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
        else:
            cap = cv2.VideoCapture(source)
        if not cap.isOpened():
            self._update(status="error", error=f"Could not open the camera or video: {source}")
            return
        is_file = isinstance(source, str) and not source.startswith(("rtsp", "http"))
        fps = cap.get(cv2.CAP_PROP_FPS) or 25

        today = datetime.now().replace(second=0, microsecond=0)
        if cfg.SIM_START:
            hh, mm = cfg.SIM_START.split(":")
            sim0 = today.replace(hour=int(hh), minute=int(mm))
        else:
            sim0 = today
        sim_time = sim0
        self._update(status="running", demo_time=sim_time.strftime("%H:%M"))

        acc_checks = deque()
        frame_i, bin_idx, bin_sum, bin_n = 0, 0, 0, 0
        forecast, event_info, alert_msg, last_alert_msg = None, None, "", ""
        now_avg, now_level, fc_level = 0.0, "-", "-"
        warning, prev_warning = False, False
        announced = set()
        t0 = time.time()
        stamps = deque(maxlen=30)

        while not self.stop_flag.is_set():
            ok, frame = cap.read()
            if not ok:
                if is_file and cfg.LOOP_VIDEO:
                    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                    continue
                self._update(status="video ended")
                break
            if frame.shape[1] > cfg.MAX_W:
                s = cfg.MAX_W / frame.shape[1]
                frame = cv2.resize(frame, None, fx=s, fy=s)
            frame_i += 1
            now = frame_i / fps if is_file else time.time() - t0
            if is_file:                                 # play a video file at its normal speed
                wait = t0 + now - time.time()
                if wait > 0:
                    time.sleep(wait)

            r = veh.track(frame, persist=True, conf=cfg.VEH_CONF, imgsz=960, iou=0.8,
                          tracker="bytetrack.yaml", verbose=False, device=device)[0]
            in_view = len(r.boxes)
            cls_ids = r.boxes.cls.int().tolist() if in_view else []
            cnt = Counter(names[i] for i in cls_ids)
            img = r.plot(line_width=2, conf=False)

            if frame_i % cfg.ACC_EVERY == 0:
                a = acc.predict(frame, conf=cfg.ACC_CONF, verbose=False, device=device)[0]
                acc_checks.append((now, len(a.boxes) > 0))
                for b in a.boxes.xyxy.tolist():
                    cv2.rectangle(img, (int(b[0]), int(b[1])), (int(b[2]), int(b[3])), (0, 0, 255), 3)
            while acc_checks and now - acc_checks[0][0] > 2.0:
                acc_checks.popleft()
            n = len(acc_checks)
            warning = n >= 3 and sum(f for _, f in acc_checks) / n >= 0.7
            if warning and not prev_warning:
                self._update(demo_time=sim_time.strftime("%H:%M"))
                self.add_alert("accident", "Possible accident detected on camera. Police notified.")
            prev_warning = warning

            bin_sum += in_view
            bin_n += 1
            cur_bin = int(now // cfg.SECONDS_PER_READING)
            if cur_bin > bin_idx:                       # one 5-minute reading is complete
                reading = bin_sum / max(bin_n, 1)
                fc.add_reading(reading)
                bin_idx, bin_sum, bin_n = cur_bin, 0, 0
                sim_time = sim0 + timedelta(minutes=5 * bin_idx)
                recent = fc.history[-3:]
                now_avg = sum(recent) / len(recent)
                now_level = level_of(now_avg)
                if fc.ready():
                    with self.lock:
                        rain = self.rain_mm
                    forecast, event_info = fc.forecast(sim_time, rain=rain, accident=int(warning))
                    fc_level = level_of(forecast)
                    if ORDER[fc_level] > ORDER[now_level] or forecast > 1.25 * max(now_avg, 1):
                        alert_msg = "Congestion expected within 30 minutes"
                    elif ORDER[fc_level] < ORDER[now_level] and forecast < 0.8 * now_avg:
                        alert_msg = "Traffic expected to ease"
                    else:
                        alert_msg = ""
                with self.lock:
                    self.state["demo_time"] = sim_time.strftime("%H:%M")
                    self.history.append({"t": sim_time.strftime("%H:%M"), "avg": round(reading, 1),
                                         "forecast": None if forecast is None else round(forecast, 1)})
                if alert_msg and alert_msg != last_alert_msg and alert_msg.startswith("Congestion"):
                    self.add_alert("forecast", f"{alert_msg} (forecast {forecast:.0f} vehicles in view).")
                last_alert_msg = alert_msg
                if event_info is None:
                    announced.clear()
                else:
                    title, mins = event_info
                    key = (title, mins == 0)
                    if key not in announced and mins <= 30:
                        announced.add(key)
                        if mins == 0:
                            self.add_alert("event", f"{title} has started. Expect heavier traffic nearby.")
                        else:
                            self.add_alert("event", f"Heads-up: {title} in {mins} min. Expect heavier traffic.")

            stamps.append(time.time())
            cur_fps = 0.0 if len(stamps) < 2 else (len(stamps) - 1) / (stamps[-1] - stamps[0] + 1e-9)
            if img.shape[1] > cfg.STREAM_W:
                s = cfg.STREAM_W / img.shape[1]
                img = cv2.resize(img, None, fx=s, fy=s)
            ok_enc, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 80])
            with self.lock:
                if ok_enc:
                    self.jpeg_bytes = buf.tobytes()
                self.state.update(
                    in_view=in_view, classes=dict(cnt), now_level=now_level, now_avg=round(now_avg, 1),
                    forecast=None if forecast is None else round(forecast, 1), forecast_level=fc_level,
                    message=alert_msg, accident_warning=bool(warning), fps=round(cur_fps, 1),
                    event=None if event_info is None else {"title": event_info[0], "minutes": event_info[1]},
                )
        cap.release()