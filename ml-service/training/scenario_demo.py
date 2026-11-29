import sys, csv
from datetime import datetime, timedelta
sys.path.insert(0, "ml-service")
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from app.ml.congestion import CongestionForecaster

DAY = "2026-12-02"           # a weekday (the presentation day)
CAM_PEAK = 20                # same value as in live_traffic.py
RAIN = 6.0                   # mm per hour for the rain scenarios

rows = list(csv.DictReader(open("data/processed/traffic_log.csv", encoding="utf-8")))
readings = [float(r["in_view_avg"]) for r in rows]
hh, mm = rows[0]["demo_time"].split(":")
t_first = datetime.strptime(DAY, "%Y-%m-%d").replace(hour=int(hh), minute=int(mm))
times = [t_first + timedelta(minutes=5 * i) for i in range(len(readings))]


def replay(events_path, rain):
    fc = CongestionForecaster(cam_peak=CAM_PEAK, events_path=events_path)
    out = []
    for c, t in zip(readings, times):
        fc.add_reading(c)
        out.append(fc.forecast(t, rain=rain)[0] if fc.ready() else None)
    return out


scenarios = {
    "Normal evening": replay("data/no_events.json", 0.0),
    "With rally event": replay("data/events.json", 0.0),
    "Heavy rain": replay("data/no_events.json", RAIN),
    "Rally + heavy rain": replay("data/events.json", RAIN),
}
names = list(scenarios)

print(f"{'time':6s}{'observed':>10s}" + "".join(f"{n:>20s}" for n in names))
table = []
for i, t in enumerate(times):
    if scenarios[names[0]][i] is None:
        continue
    vals = [scenarios[n][i] for n in names]
    print(f"{t:%H:%M}  {readings[i]:8.1f}" + "".join(f"{v:20.1f}" for v in vals))
    table.append([f"{t:%H:%M}", round(readings[i], 1)] + [round(v, 1) for v in vals])

base = [v for v in scenarios[names[0]] if v is not None]
print("\nAverage forecast compared with a normal evening:")
for n in names[1:]:
    cur = [v for v in scenarios[n] if v is not None]
    diff = sum(cur) / len(cur) - sum(base) / len(base)
    print(f"  {n:20s} {diff:+.1f} vehicles ({100 * diff / (sum(base) / len(base)):+.0f}%)")

with open("ml-service/training/reports/whatif.csv", "w", newline="") as f:
    wr = csv.writer(f)
    wr.writerow(["time", "observed"] + names)
    wr.writerows(table)

plt.figure(figsize=(10, 4.5))
plt.plot(times, readings, "k--", label="Observed (camera)", linewidth=1)
for n in names:
    xs = [t for t, v in zip(times, scenarios[n]) if v is not None]
    ys = [v for v in scenarios[n] if v is not None]
    plt.plot(xs, ys, marker="o", markersize=3, label=n)
plt.ylabel("Vehicles in view")
plt.xlabel("Demo clock")
plt.title("30-minute forecast: effect of a control-room event and rain")
plt.legend()
plt.tight_layout()
plt.savefig("ml-service/training/reports/whatif.png", dpi=150)
print("\nsaved ml-service/training/reports/whatif.png and whatif.csv")