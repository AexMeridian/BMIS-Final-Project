# BunkBasics

**Fictitious company for a class project.** BunkBasics sells dorm room kits to college students: online only, based in Spokane, cost-focus strategy. *"Your whole dorm room, $149."*

Built with Python Flask, SQLite, HTML, CSS and plain JavaScript. It runs fully offline (no CDNs, no outside images).

## Run it on your computer (Windows)

Open a terminal in this folder, then:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:BUNKBASICS_ADMIN_PASSWORD = "pick-a-password"
python app.py
```

Open <http://127.0.0.1:5000>. Staff dashboard: <http://127.0.0.1:5000/admin> (sign in with the password you set).

- If PowerShell blocks activation, run `Set-ExecutionPolicy -Scope Process Bypass` first.
- Mac/Linux: `source .venv/bin/activate` and `export BUNKBASICS_ADMIN_PASSWORD=...`.
- Without the env variable the site works, but `/admin` shows "Admin is turned off".
- Port busy? `$env:PORT = 5001` before `python app.py`.
- Orders are saved in `instance/bunkbasics.db` (delete it to start fresh).

### Tests and screenshots

```powershell
python -m pytest -q                 # 25 tests: prices, validation, CSRF, admin, offline check
python scripts/screenshots.py       # drives the site in Edge/Chrome, checks every kit add/remove,
                                    # the bundle, a full order, admin; saves PNGs to /screenshots
```

## Pages

| URL | What it is |
|---|---|
| `/` | Hero, **Build your room** SVG, savings comparison, how we keep costs low |
| `/kits` | Product cards with illustrations |
| `/about` | Story, mission, strategy, teams, contact |
| `/order` | Order form with live packing slip (kits carry over from the room) |
| `/confirmation/<random-token>` | Order number + animated delivery tracker |
| `/admin` | Password-protected: orders, revenue, most popular kit, sample-data button |

## 2-minute demo script

**0:00 Home.** "BunkBasics sells dorm kits online from Spokane. Our strategy is Porter's *cost focus*: one narrow customer, the lowest price." Point to the tagline.

**0:20 Build your room.** Scroll to the room. "It starts empty." Click **Sleep Kit**: items drop in, total and savings tick up. Click **Study Kit**, flip **Night**: the lamp comes on. Click **Study Kit** again to remove it. "Adding and removing is instant, with no page reload, because that's JavaScript in the browser."

**0:55 Bundle.** Click **Fill the whole room**: items fall in sequence, then the lights come on. "$149 versus $265 bought separately: $116 saved."

**1:10 Savings + cost.** Scroll briefly past the comparison bars and "How we keep costs low" (online only, bulk buying, standard kits, ship by hall).

**1:20 Order.** Click **Order this room**. "My kits carried over." Type a name, type your college and hall, room, date; watch the packing slip update. Place the order.

**1:40 Confirmation.** Show the order number and tracker animation. "The link has a random token, so nobody can guess someone else's order."

**1:50 Admin.** Go to `/admin`, sign in, click **Load sample orders** (clearly labeled SAMPLE). "Revenue, order count and the most popular kit come from the database." Close: "The server sets every price, so a customer can't change them."

## Client side vs. server side (plain English)

**Client side** is code that runs in the visitor's *browser*, on their own computer. In this project that's the JavaScript files in `static/js/`: the room animation, the running total, the day/night switch, the live packing slip. It makes the site feel instant, but the visitor can open developer tools and change anything in it. So it can never be trusted for anything that matters (like prices).

**Server side** is code that runs on *our* computer: `app.py` (Flask) and the SQLite database. The visitor only sees what it sends back. In this project the server:

- owns the **price list** (`catalog.py`) and recalculates every order total itself, ignoring any price sent by the browser;
- **validates** every order (known kits, college and hall entered, sensible room and date, valid email);
- checks a **CSRF token** so another website can't submit orders for a visitor;
- saves orders with **parameterized SQL** (`?` placeholders), so typed text can't be run as database commands;
- creates the **random order link** and checks the **admin password** (kept in an environment variable, not in the code).

Rule of thumb: the browser is for *convenience*, the server is for *truth and security*. The page's totals are just a preview; the server's total is the real one.

## Files

```
app.py          routes, CSRF, validation, admin       catalog.py   server-owned prices
db.py           SQLite (parameterized queries)         templates/   HTML pages
static/css      design system                          static/js    room builder, order form
tests/          pytest suite                           scripts/     screenshot + browser checks
```

## About the room images

The dorm-room pictures are photo-style renders made by me, offline and for free, with a small 3D scene (Three.js, in `scripts/render/`) that uses real lighting, soft shadows and material textures. They are not camera photographs. The website itself never uses Three.js. It only loads the finished image files in `static/img/room/`.

The home page room is built from layers: an empty-room photo plus one transparent image per item (22 items, day and night versions). Adding a kit fades its item layers in over the room.

You only need to rebuild the images if you change the 3D scene:

```
cd scripts/render
npm install
cd ../..
python scripts/render/build_all.py all
python scripts/render/postprocess_layers.py
```

## About the fonts
The site uses two open-source fonts (SIL Open Font License), bundled in `static/fonts/` so it works offline: Bricolage Grotesque (headlines) and Inter Tight (text). All styling lives in one file, `static/css/app.css`.

## Cloudflare (static demo)
Cloudflare cannot run Flask, so `scripts/build_static.py` builds a static copy into `dist/` and `wrangler.jsonc` deploys it. In that copy the order button opens an example confirmation and `/admin` explains it needs the Flask server. Rebuild with `.venv/Scripts/python scripts/build_static.py`, commit `dist/`, and push.
