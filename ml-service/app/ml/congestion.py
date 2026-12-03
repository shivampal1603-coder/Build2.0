import json
from datetime import datetime
from pathlib import Path

import numpy as np
from xgboost import XGBRegressor

# The model was trained on simulated traffic where a busy hour is about 18 vehicles in view.
SYN_PEAK = 18.0


class CongestionForecaster:
    """30-minute-ahead traffic forecast from the trained XGBoost model.

    Feed it one reading per 5 minutes (average vehicles in view). Counts from the camera are
    rescaled so that cam_peak (a busy hour for this camera) matches the busy hour of the
    training data, and the forecast is scaled back to camera units.
    """

    def __init__(self, model_path="ml-service/models/congestion_xgb.json",
                 events_path="data/events.json", cam_peak=20.0):
        self.model = XGBRegressor()
        self.model.load_model(model_path)
        self.events_path = Path(events_path)
        self.scale = SYN_PEAK / float(cam_peak)
        self.history = []                       # camera-unit counts, one per 5-minute reading

    def add_reading(self, count):
        self.history.append(float(count))
        self.history = self.history[-12:]

    def ready(self):
        return len(self.history) >= 7           # the model needs the current value and 6 earlier ones

    @staticmethod
    def _mins(text):
        h, m = text.split(":")
        return int(h) * 60 + int(m)

    def events_at(self, t):
        """Returns (event_now, event_next, info). info = (title, minutes_until_start) or None."""
        if not self.events_path.exists():
            return 0, 0, None
        try:
            events = json.loads(self.events_path.read_text(encoding="utf-8-sig"))
        except Exception:
            return 0, 0, None
        m = t.hour * 60 + t.minute
        ev_now, ev_next, info = 0, 0, None
        for e in events:
            try:
                s, end = self._mins(e["start"]), self._mins(e["end"])
            except Exception:
                continue
            title = e.get("title", "Event")
            active = (s <= m <= end) if s <= end else (m >= s or m <= end)
            if active:
                ev_now, ev_next, info = 1, 1, (title, 0)
                continue
            delta = (s - m) % 1440
            if 0 < delta <= 30:
                ev_next = 1
                if info is None or info[1] > delta:
                    info = (title, delta)
            elif 0 < delta <= 120 and info is None:
                info = (title, delta)
        return ev_now, ev_next, info

    def forecast(self, t, rain=0.0, accident=0):
        """t: datetime of the latest reading. Returns (forecast in camera units, event info)."""
        h = [c * self.scale for c in self.history]
        slot = t.hour * 12 + t.minute // 5
        ev_now, ev_next, info = self.events_at(t)
        x = np.array([[h[-1], h[-2], h[-3], h[-4], h[-7], float(np.mean(h[-6:])),
                       np.sin(2 * np.pi * slot / 288), np.cos(2 * np.pi * slot / 288),
                       t.weekday(), rain, rain, ev_now, ev_next, accident]])
        y = float(np.clip(self.model.predict(x)[0], 0, None))
        return y / self.scale, info