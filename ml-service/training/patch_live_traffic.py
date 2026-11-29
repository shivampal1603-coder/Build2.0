from pathlib import Path

p = Path("ml-service/training/live_traffic.py")
s = p.read_text(encoding="utf-8")

if "now_avg" in s:
    print("Already patched, nothing to do.")
    raise SystemExit

edits = [
    # 1. a smoothed 'now' value
    ('forecast, fc_level, event_info, alert_msg = None, "-", None, ""\n',
     'forecast, fc_level, event_info, alert_msg = None, "-", None, ""\n'
     'now_avg, now_level = 0.0, "-"          # smoothed current traffic: average of the last 3 readings\n'),
    # 2. alerts and levels use the smoothed value
    ('''            reading_level = level_of(reading)
            if fc.ready():
                forecast, event_info = fc.forecast(sim_time, rain=RAIN_MM, accident=int(warning))
                fc_level = level_of(forecast)
                if ORDER[fc_level] > ORDER[reading_level] or forecast > 1.25 * max(reading, 1):
                    alert_msg = "ALERT: congestion expected within 30 min"
                elif ORDER[fc_level] < ORDER[reading_level]:
                    alert_msg = "Traffic expected to ease"
                else:
                    alert_msg = ""''',
     '''            recent = fc.history[-3:]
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
                    alert_msg = ""'''),
    # 3. the CSV logs the smoothed level
    ('w.writerow([sim_time.strftime("%H:%M"), round(reading, 1), len(seen_ids), reading_level,',
     'w.writerow([sim_time.strftime("%H:%M"), round(reading, 1), len(seen_ids), now_level,'),
    # 4. the screen shows the smoothed value
    ('''        cv2.putText(img, f"Traffic now: {level}   Demo clock: {sim_time:%H:%M}",
                    (10, 58), font, 0.7, (0, 255, 255), 2)''',
     '''        avg_txt = "" if now_level == "-" else f" (avg {now_avg:.0f})"
        cv2.putText(img, f"Traffic now: {now_level}{avg_txt}   Demo clock: {sim_time:%H:%M}",
                    (10, 58), font, 0.7, (0, 255, 255), 2)'''),
    # 5. the old per-frame level is no longer used
    ("        level = level_of(in_view)\n\n", ""),
]
for old, new in edits:
    if old not in s:
        print("Could not find this text, so nothing was changed:\n", old[:80])
        raise SystemExit
    s = s.replace(old, new)
p.write_text(s, encoding="utf-8")
print("Patched ml-service/training/live_traffic.py")