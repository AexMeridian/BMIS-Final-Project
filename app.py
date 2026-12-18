"""BunkBasics - fictitious company for a class project.

Flask + SQLite. The server owns prices and validates every order.
Run:  python app.py
"""
import hmac
import json
import os
import re
import secrets
import time
from collections import Counter
from datetime import date, datetime, timedelta

from flask import (Flask, abort, flash, g, jsonify, redirect, render_template,
                   request, session, url_for)

import catalog
import db

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,}$")
ROOM_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 \-]{0,7}$")
HOME_MARK = "(home)"   # stored in the room column when the order ships to a home address
STREET_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ,.'#/\-]{4,59}$")
CITY_RE = re.compile(r"^[A-Za-z][A-Za-z .'\-]{1,39}$")
STATE_RE = re.compile(r"^[A-Za-z]{2}$")
ZIP_RE = re.compile(r"^\d{5}$")
HALL_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ,.'&#/()\-]{2,79}$")
NAME_RE = re.compile(r"^[^\x00-\x1f<>]{2,60}$")


def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    os.makedirs(app.instance_path, exist_ok=True)
    app.config.update(
        SECRET_KEY=os.environ.get("BUNKBASICS_SECRET_KEY") or secrets.token_hex(32),
        DATABASE=os.environ.get("BUNKBASICS_DB") or os.path.join(app.instance_path, "bunkbasics.db"),
        ADMIN_PASSWORD=os.environ.get("BUNKBASICS_ADMIN_PASSWORD", ""),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        MAX_CONTENT_LENGTH=32 * 1024,
    )
    if test_config:
        app.config.update(test_config)
    db.init_db(app.config["DATABASE"])

    # photo-realistic room layers (rendered offline by scripts/render); back-to-front drawing order
    z_order = ["bath_towels", "bath_caddy", "clean_broom", "sleep_sheet", "sleep_comforter", "sleep_pillow",
               "kitchen_plates", "kitchen_bowl", "kitchen_mug", "kitchen_utensils", "kitchen_containers",
               "study_notebooks", "study_pens", "study_organizer", "study_lamp",
               "clean_spray", "clean_wipes", "laundry_pods", "clean_bags", "bath_sandals", "laundry_bag", "laundry_hamper"]
    manifest_path = os.path.join(app.static_folder, "img", "room", "manifest.json")
    room_items = []
    if os.path.exists(manifest_path):
        with open(manifest_path, encoding="utf-8") as fh:
            raw = {m["id"]: m for m in json.load(fh)}
        room_items = [raw[i] for i in z_order if i in raw] + [m for i, m in raw.items() if i not in z_order]
    failures = {}  # ip -> (count, locked_until)  (in memory, fine for a demo)

    # ---------- security plumbing ----------
    def csrf_token():
        if "csrf" not in session:
            session["csrf"] = secrets.token_urlsafe(32)
        return session["csrf"]

    app.jinja_env.globals["csrf_token"] = csrf_token
    app.jinja_env.globals["money"] = catalog.money

    @app.before_request
    def check_csrf():
        if request.method == "POST":
            sent = request.form.get("csrf_token") or request.headers.get("X-CSRF-Token", "")
            real = session.get("csrf", "")
            if not real or not hmac.compare_digest(str(sent), real):
                abort(400, "Your form expired. Please go back, refresh, and try again.")

    @app.after_request
    def headers(resp):
        resp.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'self'")
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["Referrer-Policy"] = "same-origin"
        if request.path.startswith("/admin") or request.path.startswith("/confirmation"):
            resp.headers["Cache-Control"] = "no-store"
        return resp

    @app.errorhandler(400)
    def bad_request(e):
        return render_template("error.html", code=400, title="That didn't go through",
                               message=getattr(e, "description", "Bad request.")), 400

    @app.errorhandler(404)
    def not_found(e):
        return render_template("error.html", code=404, title="Page not found",
                               message="That page doesn't exist. Let's get you back to your room."), 404

    @app.errorhandler(413)
    def too_large(e):
        return render_template("error.html", code=413, title="Too much data",
                               message="That request was too large."), 413

    # ---------- public pages ----------
    @app.get("/")
    def home():
        return render_template("home.html", kits=catalog.KITS, bundle=catalog.BUNDLE, page="home", room_items=room_items)

    @app.get("/kits")
    def kits():
        return render_template("kits.html", kits=catalog.KITS, bundle=catalog.BUNDLE, page="kits")

    @app.get("/about")
    def about():
        return render_template("about.html", page="about")

    @app.get("/api/catalog")
    def api_catalog():
        return jsonify(kits=catalog.all_products(), singles=catalog.SINGLE_IDS,
                       bundle=catalog.BUNDLE_ID)

    # ---------- order ----------
    def form_ctx(values=None, errors=None):
        lo, hi = catalog.move_in_bounds()
        return dict(kits=catalog.KITS, bundle=catalog.BUNDLE, 
                    min_date=lo.isoformat(), max_date=hi.isoformat(),
                    values=values or {}, errors=errors or {}, page="order",
                    default_date=(date.today() + timedelta(days=14)).isoformat())

    @app.get("/order")
    def order():
        wanted = [k for k in request.args.get("kits", "").split(",") if k]
        sel = catalog.price_selection(wanted) if wanted else None
        values = {"kits": sel["ids"] if sel else []}
        return render_template("order.html", **form_ctx(values))

    def validate_order(form):
        errors, values = {}, {}
        values["name"] = (form.get("name") or "").strip()
        values["email"] = (form.get("email") or "").strip()
        for f in ("hall", "room", "street", "city", "state", "zip"):
            values[f] = (form.get(f) or "").strip()
        values["delivery"] = "home" if form.get("delivery") == "home" else "hall"
        values["move_in"] = (form.get("move_in") or "").strip()
        raw = form.getlist("kits")
        values["kits"] = raw
        sel = catalog.price_selection(raw)
        if sel is None:
            errors["kits"] = "Pick at least one kit (or the Whole Room Bundle)."
        else:
            values["kits"] = sel["ids"]
        if not NAME_RE.match(values["name"]):
            errors["name"] = "Enter your name (2-60 characters)."
        if not EMAIL_RE.match(values["email"]) or len(values["email"]) > 120:
            errors["email"] = "Enter a valid email address."
        if values["delivery"] == "home":
            if not STREET_RE.match(values["street"]):
                errors["street"] = "Enter your street address (5-60 characters)."
            if not CITY_RE.match(values["city"]):
                errors["city"] = "Enter your city."
            if not STATE_RE.match(values["state"]):
                errors["state"] = "Use the 2-letter state, like WA."
            if not ZIP_RE.match(values["zip"]):
                errors["zip"] = "Enter a 5-digit ZIP code."
            if not errors.keys() & {"street", "city", "state", "zip"}:
                values["state"] = values["state"].upper()
                values["hall"] = f'{values["street"]}, {values["city"]}, {values["state"]} {values["zip"]}'
                values["room"] = HOME_MARK
        else:
            if not HALL_RE.match(values["hall"]):
                errors["hall"] = "Enter your college and residence hall (3-80 characters)."
            if not ROOM_RE.match(values["room"]):
                errors["room"] = "Room number: letters, numbers or dashes, up to 8 characters."
        try:
            d = date.fromisoformat(values["move_in"])
            lo, hi = catalog.move_in_bounds()
            if not lo <= d <= hi:
                errors["move_in"] = f"Pick a move-in date between {lo:%b %d} and {hi:%b %d, %Y}."
        except ValueError:
            errors["move_in"] = "Pick a move-in date."
        return sel, values, errors

    @app.post("/order")
    def place_order():
        sel, values, errors = validate_order(request.form)
        if errors:
            return render_template("order.html", **form_ctx(values, errors)), 422
        token, _ = db.insert_order(
            app.config["DATABASE"], name=values["name"], email=values["email"],
            hall=values["hall"], room=values["room"], move_in=values["move_in"],
            kit_ids=sel["ids"], total=sel["total"], savings=sel["save"])
        return redirect(url_for("confirmation", token=token), code=303)

    @app.get("/confirmation/<token>")
    def confirmation(token):
        if not re.fullmatch(r"[A-Za-z0-9_\-]{10,40}", token):
            abort(404)
        o = db.get_by_token(app.config["DATABASE"], token)
        if not o:
            abort(404)
        o["sel"] = catalog.price_selection(o["kits"])
        return render_template("confirmation.html", o=o, kits=catalog.KITS,
                               bundle=catalog.BUNDLE, page="order")

    # ---------- admin ----------
    def is_admin():
        return bool(app.config["ADMIN_PASSWORD"]) and session.get("admin") is True

    @app.get("/admin")
    def admin():
        if not is_admin():
            return render_template("admin_login.html", page="admin",
                                   disabled=not app.config["ADMIN_PASSWORD"])
        show_samples = request.args.get("samples", "1") != "0"
        orders = db.list_orders(app.config["DATABASE"], include_samples=show_samples)
        for o in orders:
            o["label"] = (catalog.BUNDLE["name"] if o["kits"] == ["bundle"]
                          else ", ".join(catalog.KITS[k]["name"] for k in o["kits"] if k in catalog.KITS))
        stats = compute_stats(orders)
        return render_template("admin.html", orders=orders, stats=stats, kits=catalog.KITS,
                               show_samples=show_samples, page="admin")

    def compute_stats(orders):
        counts = Counter()
        for o in orders:
            sel = catalog.price_selection(o["kits"])
            for k in (sel["covers"] if sel else []):
                counts[k] += 1
        ranked = [(k, counts.get(k, 0)) for k in catalog.SINGLE_IDS]
        top = max(ranked, key=lambda x: x[1]) if orders else None
        return {
            "count": len(orders),
            "revenue": sum(o["total_cents"] for o in orders),
            "saved": sum(o["savings_cents"] for o in orders),
            "samples": sum(1 for o in orders if o["is_sample"]),
            "bundles": sum(1 for o in orders if o["kits"] == ["bundle"]),
            "ranked": ranked,
            "top": top,
            "max": max([c for _, c in ranked] + [1]),
        }

    @app.post("/admin/login")
    def admin_login():
        ip = request.remote_addr or "?"
        count, locked = failures.get(ip, (0, 0))
        if locked > time.time():
            abort(400, "Too many attempts. Wait a minute and try again.")
        pw = app.config["ADMIN_PASSWORD"]
        sent = request.form.get("password", "")
        if pw and hmac.compare_digest(sent.encode(), pw.encode()):
            failures.pop(ip, None)
            session.clear()
            session["admin"] = True
            csrf_token()
            return redirect(url_for("admin"), code=303)
        count += 1
        failures[ip] = (count, time.time() + 60 if count >= 5 else 0)
        flash("Incorrect password." if pw else "Admin is disabled until a password is set.")
        return redirect(url_for("admin"), code=303)

    @app.post("/admin/logout")
    def admin_logout():
        session.clear()
        return redirect(url_for("home"), code=303)

    @app.post("/admin/sample-orders")
    def admin_samples():
        if not is_admin():
            abort(403)
        lo, _ = catalog.move_in_bounds()
        db.add_sample_orders(app.config["DATABASE"], catalog.price_selection,
                             (lo + timedelta(days=10)).isoformat())
        return redirect(url_for("admin"), code=303)

    @app.post("/admin/clear-samples")
    def admin_clear():
        if not is_admin():
            abort(403)
        db.clear_samples(app.config["DATABASE"])
        return redirect(url_for("admin"), code=303)

    @app.template_filter("dest")
    def dest_filter(o):
        return o["hall"] if o["room"] == HOME_MARK else f'{o["hall"]}, room {o["room"]}'

    @app.template_filter("when")
    def when(iso):
        try:
            return datetime.fromisoformat(iso).strftime("%b %d, %H:%M UTC")
        except ValueError:
            return iso

    @app.template_filter("pretty_date")
    def pretty_date(iso):
        try:
            return date.fromisoformat(iso).strftime("%a, %b %d, %Y")
        except ValueError:
            return iso

    return app


if __name__ == "__main__":
    application = create_app()
    if not application.config["ADMIN_PASSWORD"]:
        print("NOTE: BUNKBASICS_ADMIN_PASSWORD is not set, so /admin is disabled.")
    application.run(host="127.0.0.1", port=int(os.environ.get("PORT", 5000)), debug=False)
