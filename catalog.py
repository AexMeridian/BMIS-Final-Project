"""Server-owned catalog. Prices live ONLY here; the browser never decides a price."""
from datetime import date, timedelta

# prices in cents to avoid float rounding
KITS = {
    "sleep":   {"name": "Sleep Kit",   "price": 4900, "separate": 7200,
                "items": ["Twin XL sheets", "Pillow", "Comforter"]},
    "bath":    {"name": "Bath Kit",    "price": 2900, "separate": 4300,
                "items": ["2 towels", "Shower caddy", "Sandals"]},
    "study":   {"name": "Study Kit",   "price": 3400, "separate": 4900,
                "items": ["LED lamp", "3 notebooks", "Pens", "Desk organizer"]},
    "kitchen": {"name": "Kitchen Kit", "price": 3200, "separate": 4600,
                "items": ["Bowl", "Plate", "Mug", "Utensils", "Containers"]},
    "laundry": {"name": "Laundry Kit", "price": 1800, "separate": 2700,
                "items": ["Hamper", "Wash bag", "40 detergent pods"]},
    "clean":   {"name": "Clean Kit",   "price": 1900, "separate": 2800,
                "items": ["Spray", "Wipes", "Broom and dustpan", "Trash bags"]},
}
SINGLE_IDS = list(KITS)
BUNDLE = {"name": "Whole Room Bundle", "price": 14900, "separate": 26500,
          "items": ["All six kits"]}
BUNDLE_ID = "bundle"

HALLS = ["Burch Hall", "Campion Hall", "Corkery Hall", "Goller Hall",
         "Madonna Hall", "Welch Hall", "Coughlin Hall", "Twohy Hall",
         "Off-campus housing"]

MAX_ADVANCE_DAYS = 120


def all_products():
    d = {k: dict(v) for k, v in KITS.items()}
    d[BUNDLE_ID] = dict(BUNDLE)
    return d


def price_selection(ids):
    """Normalise a list of kit ids and price it. Returns dict or None if invalid.
    Bundle supersedes single kits. Duplicates are collapsed."""
    if not isinstance(ids, (list, tuple)) or not ids:
        return None
    seen = []
    for i in ids:
        if not isinstance(i, str) or (i not in KITS and i != BUNDLE_ID):
            return None
        if i not in seen:
            seen.append(i)
    if BUNDLE_ID in seen or set(seen) == set(SINGLE_IDS):
        seen = [BUNDLE_ID]
    if seen == [BUNDLE_ID]:
        return {"ids": seen, "total": BUNDLE["price"], "separate": BUNDLE["separate"],
                "save": BUNDLE["separate"] - BUNDLE["price"],
                "covers": list(SINGLE_IDS)}
    seen = [k for k in SINGLE_IDS if k in seen]  # canonical order
    total = sum(KITS[k]["price"] for k in seen)
    sep = sum(KITS[k]["separate"] for k in seen)
    return {"ids": seen, "total": total, "separate": sep, "save": sep - total,
            "covers": seen}


def move_in_bounds(today=None):
    today = today or date.today()
    return today + timedelta(days=1), today + timedelta(days=MAX_ADVANCE_DAYS)


def money(cents):
    return f"${cents / 100:,.0f}" if cents % 100 == 0 else f"${cents / 100:,.2f}"
