"""Build a static copy of the site into dist/ for Cloudflare (Workers static assets).
Cloudflare cannot run Flask or SQLite, so the order form and staff dashboard are demo-only there.
Run:  .venv/Scripts/python scripts/build_static.py"""
import os, re, shutil, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.environ["BUNKBASICS_DB"] = os.path.join(tempfile.mkdtemp(), "build.db")
os.environ["BUNKBASICS_ADMIN_PASSWORD"] = "unused"
from flask import render_template
from app import create_app

DIST = os.path.join(ROOT, "dist")
app = create_app()
client = app.test_client()
shutil.rmtree(DIST, ignore_errors=True)
shutil.copytree(os.path.join(ROOT, "static"), os.path.join(DIST, "static"), dirs_exist_ok=True)

def write(path, html):
    out = os.path.join(DIST, path.strip("/"), "index.html") if path != "/" else os.path.join(DIST, "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf8").write(html)

for p in ("/", "/kits", "/about"):
    write(p, client.get(p).get_data(as_text=True))

# order form: no server on Cloudflare, so the form opens a demo confirmation page instead
order = client.get("/order").get_data(as_text=True)
order = order.replace('method="post" action="/order"', 'method="get" action="/confirmation-demo/"')
order = re.sub(r'<form method="post" action="[^"]*"', '<form method="get" action="/confirmation-demo/"', order)
order = order.replace('<strong>Simulated order.</strong>', '<strong>Static demo.</strong> This copy is hosted without a server, so the button opens an example confirmation. The full version checks prices and saves orders on the server.')
write("/order", order)

page = client.get("/order").get_data(as_text=True)
tok = re.search(r'name="csrf_token" value="([^"]+)"', page).group(1)
r = client.post("/order", data={"csrf_token": tok, "kits": ["sleep", "bath"], "name": "Sample Student",
    "email": "student@example.com", "hall": __import__("catalog").HALLS[0], "room": "214",
    "move_in": re.search(r'name="move_in"[^>]*value="([^"]+)"', page).group(1)})
if r.status_code not in (302, 303):
    sys.exit("could not create demo order: %s" % r.status_code)
conf = client.get(r.headers["Location"]).get_data(as_text=True)
conf = re.sub(r'<div class="link-box" id="order-link">[^<]*</div>', '<div class="link-box" id="order-link">Demo page. The full version gives each order its own private link.</div>', conf)
write("/confirmation-demo", conf)

with app.test_request_context("/admin"):
    admin = render_template("error.html", page="admin", code="Demo", title="Staff dashboard",
        message="The dashboard needs the Flask server and database, so it is not part of this static copy. Run the project locally to see it.")
write("/admin", admin)
print("built", DIST)
