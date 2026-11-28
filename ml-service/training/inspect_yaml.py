from pathlib import Path
from collections import Counter

RAW = Path("data/raw")

for y in RAW.rglob("*.yaml"):
    print("\n---", y.relative_to(RAW))
    print(y.read_text())

# class ids used in archive3.0
cnt = Counter()
for t in (RAW / "archive3.0").rglob("labels/**/*.txt"):
    for line in t.read_text().splitlines():
        if line.strip():
            cnt[line.split()[0]] += 1
print("\narchive3.0 class ids:", dict(sorted(cnt.items())))