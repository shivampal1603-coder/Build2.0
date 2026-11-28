import numpy as np
import pandas as pd
from pathlib import Path

rng = np.random.default_rng(42)
DAYS, STEP_MIN = 120, 5
PER_DAY = 24 * 60 // STEP_MIN                      # 288 readings per day
n = DAYS * PER_DAY
idx = pd.date_range("2026-01-01", periods=n, freq=f"{STEP_MIN}min")
hour = (idx.hour + idx.minute / 60).to_numpy()
dow = idx.dayofweek.to_numpy()

def bump(h, centre, width):
    return np.exp(-((h - centre) / width) ** 2)

weekday = dow < 5
base = np.where(
    weekday,
    4 + 11 * bump(hour, 9, 1.5) + 13 * bump(hour, 18, 2.0) + 6 * bump(hour, 13, 2.5),
    3 + 8 * bump(hour, 12, 3.0) + 7 * bump(hour, 19, 2.0),
)
base = base * np.repeat(rng.uniform(0.9, 1.1, DAYS), PER_DAY)    # day-to-day variation

rain = np.zeros(n)                                  # mm per hour
event = np.zeros(n)                                 # 1 while a rally / protest / festival runs
event_extra = np.zeros(n)
accident = np.zeros(n)

for d in range(DAYS):
    if rng.random() < 0.25:                         # a rainy spell on 25 percent of days
        start = d * PER_DAY + int(rng.uniform(0, 20) * 12)
        length = int(rng.uniform(1, 4) * 12)
        rain[start:start + length] = rng.uniform(1, 10)
    if rng.random() < 0.07:                         # an event on 7 percent of days, 16:00 to 20:00
        start = d * PER_DAY + 16 * 12
        event[start:start + 48] = 1
        event_extra[start:start + 48] = rng.uniform(6, 12)

for i in range(n):                                  # random accidents, each lasts 30 minutes
    if rng.random() < 0.0015:
        accident[i:i + 6] = 1

mean = base * (1 + np.minimum(0.05 * rain, 0.5)) + event_extra + 8 * accident
count = rng.poisson(np.maximum(mean, 0.5))

df = pd.DataFrame({"time": idx, "count": count, "rain": rain,
                   "event": event, "accident": accident})
out = Path("data/processed/synthetic_traffic.csv")
out.parent.mkdir(parents=True, exist_ok=True)
df.to_csv(out, index=False)
print("rows:", len(df), "| saved to", out)
print(df["count"].describe().round(1))