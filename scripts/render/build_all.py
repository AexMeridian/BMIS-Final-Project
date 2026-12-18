"""Render every image the website uses.  python scripts/render/build_all.py [shots|layers|all]"""
import io, json, sys, time
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter
sys.path.insert(0, str(Path(__file__).parent))
from driver import session

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "static" / "img" / "room"
(OUT / "items").mkdir(parents=True, exist_ok=True)
(OUT / "kits").mkdir(parents=True, exist_ok=True)

SHOTS = {  # close-up cameras for the Kits page
    "sleep":   dict(vis=["sleep_sheet", "sleep_comforter", "sleep_pillow"], pos=[-0.1, 1.25, 1.2], look=[-1.25, 0.62, -2.1], fov=46),
    "bath":    dict(vis=["bath_towels", "bath_caddy"], pos=[-0.4, 1.5, 0.6], look=[-1.1, 1.42, -2.5], fov=33),
    "study":   dict(vis=["study_lamp", "study_notebooks", "study_pens", "study_organizer"], pos=[1.0, 1.55, -0.3], look=[1.7, 0.95, -2.4], fov=34),
    "kitchen": dict(vis=["kitchen_plates", "kitchen_bowl", "kitchen_mug", "kitchen_utensils", "kitchen_containers"], pos=[0.6, 1.5, -0.2], look=[0.5, 1.0, -2.4], fov=30),
    "laundry": dict(vis=["laundry_hamper", "laundry_bag", "laundry_pods"], pos=[-0.7, 1.15, 1.2], look=[-1.1, 0.3, -1.05], fov=46),
    "clean":   dict(vis=["clean_spray", "clean_wipes", "clean_broom", "clean_bags"], pos=[0.95, 1.3, 0.7], look=[1.0, 1.0, -1.6], fov=48),
}

def vignette(img, strength=0.16):
    w, h = img.size
    m = Image.new("L", (w, h), 0); d = ImageDraw.Draw(m)
    d.ellipse((-w * 0.25, -h * 0.25, w * 1.25, h * 1.25), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(w * 0.12))
    dark = Image.new("RGB", (w, h), (10, 14, 30))
    return Image.composite(img, Image.blend(img, dark, strength * 3), m)

def save_jpg(png, path, size=None, crop32=False, q=88, vig=True):
    im = Image.open(io.BytesIO(png)).convert("RGB")
    if crop32:
        w, h = im.size; nh = int(w * 2 / 3); t = (h - nh) // 2; im = im.crop((0, t, w, t + nh))
    if vig: im = vignette(im)
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(path, "JPEG", quality=q, optimize=True, progressive=True)

def main(what):
    t0 = time.time()
    with session() as (page, render):
        items = page.evaluate("window.itemList")
        if what in ("shots", "all"):
            save_jpg(render({"mode": "day", "visible": [], "format": "png"}), OUT / "bg-day.jpg", (1400, 1050))
            save_jpg(render({"mode": "night", "visible": [], "format": "png"}), OUT / "bg-night.jpg", (1400, 1050))
            save_jpg(render({"mode": "night", "visible": [], "lampOn": True, "format": "png"}), OUT / "bg-night-lamp.jpg", (1400, 1050))
            for k, c in SHOTS.items():
                png = render({"mode": "day", "visible": c["vis"], "cam": {"pos": c["pos"], "look": c["look"], "fov": c["fov"]}})
                save_jpg(png, OUT / "kits" / f"{k}.jpg", (1100, 733), crop32=True)
                print("shot", k, round(time.time() - t0))
            save_jpg(render({"mode": "day", "visible": "all"}), OUT / "kits" / "bundle.jpg", (1100, 825), vig=True)
            save_jpg(render({"mode": "day", "visible": "all"}), OUT / "kits" / "bundle-wide.jpg", (1400, 1050))
        if what in ("layers", "all"):
            manifest = []
            for it in items:
                imgs = {}
                for mode in ("day", "night"):
                    imgs[mode] = Image.open(io.BytesIO(render({"mode": mode, "only": it["id"]}))).convert("RGBA")
                boxes = []
                for im in imgs.values():
                    a = im.getchannel("A").point(lambda v: 255 if v > 6 else 0)
                    b = a.getbbox()
                    if b: boxes.append(b)
                x0 = min(b[0] for b in boxes) - 3; y0 = min(b[1] for b in boxes) - 3; x1 = max(b[2] for b in boxes) + 3; y1 = max(b[3] for b in boxes) + 3
                x0, y0, x1, y1 = max(0, x0), max(0, y0), min(1600, x1), min(1200, y1)
                for mode, im in imgs.items():
                    im.crop((x0, y0, x1, y1)).save(OUT / "items" / f"{it['id']}-{mode[0]}.webp", "WEBP", quality=90, method=6)
                manifest.append({"id": it["id"], "kit": it["kit"], "x": round(x0 / 16, 3), "y": round(y0 / 12, 3), "w": round((x1 - x0) / 16, 3), "h": round((y1 - y0) / 12, 3)})
                print("layer", it["id"], round(time.time() - t0))
            (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1))
    print("done", round(time.time() - t0), "s")

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "all")
