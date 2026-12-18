"""Strip shadow-only pixels from item layers and re-crop them (the site adds a CSS drop-shadow instead).
Run after build_all.py layers:  python scripts/render/postprocess_layers.py"""
import json
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / "static" / "img" / "room"
CUT = 112  # shadow-catcher alpha tops out at ~107

def clean(im):
    r, g, b, a = im.split()
    # overlapping catcher faces stack into darker, semi-transparent shadow-coloured pixels: drop them
    dark = Image.merge("RGB", (r, g, b)).convert("L").point(lambda v: 255 if v < 22 else 0)
    a = a.point(lambda v: 0 if v <= CUT else (255 if v >= 250 else int((v - CUT) * 255 / (255 - CUT))))
    a = Image.composite(a.point(lambda v: v if v >= 250 else 0), a, dark)
    return Image.merge("RGBA", (r, g, b, a))

manifest = json.loads((OUT / "manifest.json").read_text())
for m in manifest:
    ims = {}
    for s in "dn":
        ims[s] = clean(Image.open(OUT / "items" / f"{m['id']}-{s}.webp").convert("RGBA"))
    boxes = [b for b in (im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox() for im in ims.values()) if b]
    x0 = max(0, min(b[0] for b in boxes) - 2); y0 = max(0, min(b[1] for b in boxes) - 2)
    x1 = min(ims["d"].width, max(b[2] for b in boxes) + 2); y1 = min(ims["d"].height, max(b[3] for b in boxes) + 2)
    for s, im in ims.items():
        im.crop((x0, y0, x1, y1)).save(OUT / "items" / f"{m['id']}-{s}.webp", "WEBP", quality=90, method=6)
    ox, oy = m["x"] * 16, m["y"] * 12
    m.update(x=round((ox + x0) / 16, 3), y=round((oy + y0) / 12, 3), w=round((x1 - x0) / 16, 3), h=round((y1 - y0) / 12, 3))
(OUT / "manifest.json").write_text(json.dumps(manifest, indent=1))
print("ok", len(manifest))
