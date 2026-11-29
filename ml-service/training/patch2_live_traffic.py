from pathlib import Path

p = Path("ml-service/training/live_traffic.py")
s = p.read_text(encoding="utf-8")

if "panel = img.copy()" in s:
    print("Already patched, nothing to do.")
    raise SystemExit

edits = [
    # a dark panel behind the text so boxes and labels can't hide it
    ('        font = cv2.FONT_HERSHEY_SIMPLEX\n',
     '        font = cv2.FONT_HERSHEY_SIMPLEX\n'
     '        panel = img.copy()\n'
     '        cv2.rectangle(panel, (0, 0), (840, 215), (0, 0, 0), -1)\n'
     '        img = cv2.addWeighted(panel, 0.6, img, 0.4, 0)\n'),
    # early warning wording for upcoming events
    ('            when = "now" if event_info[1] == 0 else f"in {event_info[1]} min"\n',
     '            if event_info[1] == 0:\n'
     '                when = "now"\n'
     '            elif event_info[1] <= 30:\n'
     '                when = f"in {event_info[1]} min, expect heavier traffic"\n'
     '            else:\n'
     '                when = f"in {event_info[1]} min"\n'),
]
for old, new in edits:
    if old not in s:
        print("Could not find this text, so nothing was changed:\n", old[:80])
        raise SystemExit
    s = s.replace(old, new)
p.write_text(s, encoding="utf-8")
print("Patched ml-service/training/live_traffic.py")