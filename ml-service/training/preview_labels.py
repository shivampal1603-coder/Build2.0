import cv2, random
from pathlib import Path

root = Path("data/raw/Accident detection model.v2i.yolov8/train")
out = Path("data/processed/label_check")
out.mkdir(parents=True, exist_ok=True)

# only pick images that actually have a box
with_box = [f for f in (root / "images").glob("*.jpg")
            if (root / "labels" / (f.stem + ".txt")).read_text().strip()]
for f in random.sample(with_box, 20):
    im = cv2.imread(str(f)); H, W = im.shape[:2]
    for l in (root / "labels" / (f.stem + ".txt")).read_text().splitlines():
        c, x, y, w, h = l.split()[:5]
        x, y, w, h = map(float, (x, y, w, h))
        cv2.rectangle(im, (int((x-w/2)*W), int((y-h/2)*H)),
                          (int((x+w/2)*W), int((y+h/2)*H)), (0, 0, 255), 2)
    cv2.imwrite(str(out / f.name), im)
print("saved to", out)