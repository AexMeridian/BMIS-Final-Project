"""Cut the AI-made photos (magenta background) into the transparent layers the room builder uses.

Inputs (static/img/photos/): bed-source.jpeg (made bed, same frame as the empty room photo)
                             items-source.jpeg (19 items on a 5-column grid)
Outputs: static/img/room/items/<id>-d.webp (day), <id>-n.webp (night), static/img/room/manifest.json
Run: .venv/Scripts/python scripts/build_room_layers.py   (needs only Pillow)
"""
import json, os
from collections import deque
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PH = os.path.join(ROOT, "static", "img", "photos")
OUT = os.path.join(ROOT, "static", "img", "room", "items")
RW, RH = 1152, 864  # room photo size

def key(path):
    """Magenta -> transparent, with spill removed from the edges."""
    im = Image.open(path).convert("RGB")
    px = im.load(); w, h = im.size
    out = Image.new("RGBA", (w, h)); op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            m = min(r, b) - g              # how magenta the pixel is
            a = 1.0 - max(0.0, min(1.0, (m - 35) / 120.0))
            if a < 0.02:
                continue
            s = max(0, m)                  # despill
            op[x, y] = (max(0, r - s), g, max(0, b - s), int(a * 255))
    return out

def components(img, grow=14):
    a = img.getchannel("A").point(lambda v: 255 if v > 90 else 0)
    big = a.filter(ImageFilter.MaxFilter(grow * 2 + 1))
    w, h = big.size; bp = big.load(); seen = bytearray(w * h); comps = []
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            if bp[x, y] and not seen[y * w + x]:
                q = deque([(x, y)]); seen[y * w + x] = 1; x0 = x1 = x; y0 = y1 = y; n = 0
                while q:
                    cx, cy = q.popleft(); n += 1
                    x0 = min(x0, cx); x1 = max(x1, cx); y0 = min(y0, cy); y1 = max(y1, cy)
                    for nx, ny in ((cx+2, cy), (cx-2, cy), (cx, cy+2), (cx, cy-2)):
                        if 0 <= nx < w and 0 <= ny < h and bp[nx, ny] and not seen[ny * w + nx]:
                            seen[ny * w + nx] = 1; q.append((nx, ny))
                if n > 200:
                    comps.append((x0 - grow, y0 - grow, x1 + grow, y1 + grow))
    return comps

def night(img):
    r, g, b, a = img.split()
    r = r.point(lambda v: int(v * .42)); g = g.point(lambda v: int(v * .50)); b = b.point(lambda v: int(v * .68))
    return Image.merge("RGBA", (r, g, b, a))

def trim(img, box):
    c = img.crop(box); bb = c.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    return c.crop(bb), (box[0] + bb[0], box[1] + bb[1])

# id, kit, x_left %, y_bottom %, width in room px (height follows the photo's own shape)
PLACE = [
 ("bath_towels", "bath", 15.6, 34.3, 125), ("bath_caddy", "bath", 2.6, 34.0, 85), ("bath_sandals", "bath", 39.0, 92.0, 92),
 ("study_lamp", "study", 86.2, 61.8, 84), ("study_notebooks", "study", 71.8, 64.0, 82),
 ("study_pens", "study", 83.6, 61.3, 30), ("study_organizer", "study", 79.2, 62.5, 66),
 ("kitchen_plates", "kitchen", 40.8, 42.0, 48), ("kitchen_bowl", "kitchen", 45.0, 42.0, 40), ("kitchen_mug", "kitchen", 48.4, 42.0, 30),
 ("kitchen_utensils", "kitchen", 50.8, 42.0, 21), ("kitchen_containers", "kitchen", 37.5, 42.0, 34),
 ("laundry_hamper", "laundry", 44.0, 88.0, 92), ("laundry_bag", "laundry", 51.0, 89.0, 78), ("laundry_pods", "laundry", 64.5, 91.0, 52),
 ("clean_spray", "clean", 56.2, 59.6, 28), ("clean_wipes", "clean", 59.6, 59.6, 32), ("clean_broom", "clean", 51.6, 79.5, 100), ("clean_bags", "clean", 55.5, 97.0, 100),
]

def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        os.remove(os.path.join(OUT, f))
    manifest = []
    # the made bed keeps its exact place from the room photo
    bed = key(os.path.join(PH, "bed-source.jpeg"))
    bed, (bx, by) = trim(bed, (0, 0, RW, RH))
    save("sleep_bed", bed, OUT)
    manifest.append(dict(id="sleep_bed", kit="sleep", x=round(bx / RW * 100, 3), y=round(by / RH * 100, 3),
                         w=round(bed.width / RW * 100, 3), h=round(bed.height / RH * 100, 3)))
    sheet = key(os.path.join(PH, "items-source.jpeg"))
    boxes = components(sheet)
    boxes.sort(key=lambda b: (b[1] + b[3]) / 2)
    rows = [boxes[0:5], boxes[5:10], boxes[10:15], boxes[15:19]]
    ordered = [b for r in rows for b in sorted(r, key=lambda b: b[0])]
    assert len(ordered) == 19, len(boxes)
    names = ["bath_towels", "bath_caddy", "bath_sandals", "study_lamp", "study_notebooks",
             "study_pens", "study_organizer", "kitchen_plates", "kitchen_bowl", "kitchen_mug",
             "kitchen_utensils", "kitchen_containers", "laundry_hamper", "laundry_bag", "laundry_pods",
             "clean_spray", "clean_wipes", "clean_broom", "clean_bags"]
    crops = {n: trim(sheet, b)[0] for n, b in zip(names, ordered)}
    for id_, kit, xl, yb, wpx in PLACE:
        c = crops[id_]; hpx = round(wpx * c.height / c.width)
        c = c.resize((wpx, hpx), Image.LANCZOS)
        save(id_, c, OUT)
        manifest.append(dict(id=id_, kit=kit, x=xl, y=round(yb - hpx / RH * 100, 3),
                             w=round(wpx / RW * 100, 3), h=round(hpx / RH * 100, 3)))
    with open(os.path.join(ROOT, "static", "img", "room", "manifest.json"), "w") as fh:
        json.dump(manifest, fh, indent=1)
    print("layers:", len(manifest))

def save(id_, img, out):
    img.save(os.path.join(out, id_ + "-d.webp"), quality=92, method=6)
    night(img).save(os.path.join(out, id_ + "-n.webp"), quality=92, method=6)

if __name__ == "__main__":
    main()
