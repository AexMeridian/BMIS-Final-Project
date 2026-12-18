import os
import re
import sqlite3
from datetime import date, timedelta

import catalog
import db
from conftest import get_csrf

STATIC_AND_TEMPLATES = [os.path.join(r, f) for d in ("static", "templates")
                        for r, _, fs in os.walk(os.path.join(os.path.dirname(__file__), "..", d)) for f in fs]


def good_form(token, **over):
    f = {"csrf_token": token, "kits": ["sleep", "bath"], "name": "Ava Thompson",
         "email": "ava@example.com", "hall": "Burch Hall", "room": "214",
         "move_in": (date.today() + timedelta(days=20)).isoformat()}
    f.update(over)
    return f


# ---------- catalog / pricing ----------
def test_prices_match_the_brief():
    exp = {"sleep": (49, 72), "bath": (29, 43), "study": (34, 49),
           "kitchen": (32, 46), "laundry": (18, 27), "clean": (19, 28)}
    for k, (p, s) in exp.items():
        assert catalog.KITS[k]["price"] == p * 100 and catalog.KITS[k]["separate"] == s * 100
    assert catalog.BUNDLE["price"] == 14900 and catalog.BUNDLE["separate"] == 26500
    assert sum(k["separate"] for k in catalog.KITS.values()) == 26500


def test_price_selection_rules():
    p = catalog.price_selection(["sleep", "bath"])
    assert p["total"] == 7800 and p["save"] == 3700
    assert catalog.price_selection(["bundle", "sleep"])["ids"] == ["bundle"]
    assert catalog.price_selection(catalog.SINGLE_IDS)["total"] == 14900   # all six = bundle
    assert catalog.price_selection(["sleep", "sleep"])["total"] == 4900    # duplicates collapse
    for bad in ([], None, ["nope"], [1], "sleep", ["sleep", "__proto__"]):
        assert catalog.price_selection(bad) is None


# ---------- pages ----------
def test_public_pages_render(client):
    for path in ["/", "/kits", "/about", "/order"]:
        r = client.get(path)
        assert r.status_code == 200, path
        html = r.get_data(as_text=True)
        assert "Fictitious company for a class project." in html
    assert "Your whole dorm room" in client.get("/").get_data(as_text=True)
    assert client.get("/nope").status_code == 404


def test_order_page_prefills_kits_from_query(client):
    html = client.get("/order?kits=study,clean").get_data(as_text=True)
    assert re.search(r'value="study"[^>]*checked', html) and re.search(r'value="clean"[^>]*checked', html)
    assert not re.search(r'value="sleep"[^>]*checked', html)


def test_no_payment_fields(client):
    html = client.get("/order").get_data(as_text=True).lower()
    for word in ("card number", "cvv", "credit card", "expiry"):
        assert word not in html


def test_everything_works_offline_no_external_urls():
    pat = re.compile(r"""(?:src|href)\s*=\s*["']\s*(?:https?:)?//|url\(\s*["']?https?:|@import\s+url\(\s*["']?https?:|\bfetch\(\s*["']https?:""")
    for path in STATIC_AND_TEMPLATES:
        text = open(path, encoding="utf-8", errors="ignore").read()
        assert not pat.search(text), f"external reference in {path}"


def test_security_headers(client):
    r = client.get("/")
    assert "default-src 'self'" in r.headers["Content-Security-Policy"]
    assert "script-src 'self'" in r.headers["Content-Security-Policy"]
    assert r.headers["X-Content-Type-Options"] == "nosniff"


# ---------- order flow ----------
def test_valid_order_saved_and_redirects_to_random_link(client, app):
    token = get_csrf(client)
    r = client.post("/order", data=good_form(token))
    assert r.status_code == 303
    link = r.headers["Location"]
    assert link.startswith("/confirmation/") and len(link.split("/")[-1]) >= 20
    page = client.get(link).get_data(as_text=True)
    assert re.search(r"BB-\d{5}", page) and "Burch Hall" in page and "$78" in page
    row = db.list_orders(app.config["DATABASE"])[0]
    assert row["total_cents"] == 7800 and row["savings_cents"] == 3700 and row["is_sample"] == 0


def test_server_ignores_client_prices(client, app):
    token = get_csrf(client)
    r = client.post("/order", data=good_form(token, kits=["bundle"], total="1", price="1", total_cents="1"))
    assert r.status_code == 303
    assert db.list_orders(app.config["DATABASE"])[0]["total_cents"] == 14900


def test_bundle_plus_kits_normalised(client, app):
    token = get_csrf(client)
    client.post("/order", data=good_form(token, kits=["bundle", "sleep", "bath"]))
    o = db.list_orders(app.config["DATABASE"])[0]
    assert o["kits"] == ["bundle"] and o["total_cents"] == 14900


def test_all_six_singles_become_bundle(client, app):
    token = get_csrf(client)
    client.post("/order", data=good_form(token, kits=catalog.SINGLE_IDS))
    assert db.list_orders(app.config["DATABASE"])[0]["total_cents"] == 14900


def test_every_single_kit_orders_correctly(client, app):
    for k, v in catalog.KITS.items():
        token = get_csrf(client)
        assert client.post("/order", data=good_form(token, kits=[k])).status_code == 303
        assert db.list_orders(app.config["DATABASE"])[0]["total_cents"] == v["price"]


def test_validation_rejects_bad_input(client, app):
    token = get_csrf(client)
    past = (date.today() - timedelta(days=2)).isoformat()
    far = (date.today() + timedelta(days=400)).isoformat()
    cases = [dict(kits=[]), dict(kits=["fake"]), dict(name=""), dict(name="x"), dict(name="<b>hi</b>"),
             dict(email="nope"), dict(hall=""), dict(hall="<b>x</b>"), dict(hall="x" * 90), dict(room=""), dict(room="x" * 30),
             dict(move_in="garbage"), dict(move_in=past), dict(move_in=far), dict(move_in="")]
    for c in cases:
        r = client.post("/order", data=good_form(token, **c))
        assert r.status_code == 422, c
    assert db.list_orders(app.config["DATABASE"]) == []


def test_validation_errors_keep_user_input(client):
    token = get_csrf(client)
    r = client.post("/order", data=good_form(token, email="bad", name="Keep Me"))
    html = r.get_data(as_text=True)
    assert "Enter a valid email" in html and "Keep Me" in html


def test_csrf_required_on_every_post(client):
    assert client.post("/order", data=good_form("wrong")).status_code == 400
    client.get("/order")
    assert client.post("/order", data=good_form("")).status_code == 400
    assert client.post("/admin/login", data={"password": "s3cret-pass"}).status_code == 400
    assert client.post("/admin/sample-orders").status_code == 400


def test_sql_injection_stored_as_plain_text(client, app):
    evil = "Robert'); DROP TABLE orders;--"
    t = get_csrf(client)
    r = client.post("/order", data=good_form(t, name=evil))
    assert r.status_code == 303                       # apostrophes/semicolons are legal in names
    assert db.list_orders(app.config["DATABASE"])[0]["name"] == evil
    page = client.get(r.headers["Location"]).get_data(as_text=True)
    assert "Robert&#39;); DROP TABLE orders;--" in page  # shown as text, escaped
    assert client.post("/order", data=good_form(t, room="1' OR '1'='1")).status_code == 422
    with sqlite3.connect(app.config["DATABASE"]) as c:  # table still there, still one row
        assert c.execute("SELECT count(*) FROM orders").fetchone()[0] == 1


def test_xss_is_escaped_on_confirmation(client):
    token = get_csrf(client)
    r = client.post("/order", data=good_form(token, name="Al <script>alert(1)</script>"))
    assert r.status_code == 422  # rejected outright


def test_confirmation_needs_the_random_token(client, app):
    token = get_csrf(client)
    client.post("/order", data=good_form(token))
    assert client.get("/confirmation/1").status_code == 404
    assert client.get("/confirmation/doesnotexistdoesnotexist").status_code == 404
    assert client.get("/confirmation/BB-12345").status_code == 404
    assert client.get("/confirmation/../admin").status_code == 404


def test_tokens_are_unique_and_unguessable(client, app):
    toks = set()
    for _ in range(5):
        t = get_csrf(client)
        toks.add(client.post("/order", data=good_form(t)).headers["Location"])
    assert len(toks) == 5


# ---------- admin ----------
def login(client, pw="s3cret-pass"):
    t = get_csrf(client, "/admin")
    return client.post("/admin/login", data={"csrf_token": t, "password": pw})


def test_admin_requires_password(client):
    html = client.get("/admin").get_data(as_text=True)
    assert "Dashboard sign-in" in html and "Orders received" not in html
    login(client, "wrong")
    assert "Orders received" not in client.get("/admin").get_data(as_text=True)
    login(client)
    assert "Orders received" in client.get("/admin").get_data(as_text=True)


def test_admin_disabled_without_env_password(tmp_path):
    from app import create_app
    app = create_app({"DATABASE": str(tmp_path / "x.db"), "TESTING": True, "ADMIN_PASSWORD": ""})
    c = app.test_client()
    assert "Admin is turned off" in c.get("/admin").get_data(as_text=True)
    t = get_csrf(c, "/admin")
    c.post("/admin/login", data={"csrf_token": t, "password": ""})
    assert "Orders received" not in c.get("/admin").get_data(as_text=True)


def test_admin_actions_blocked_when_logged_out(client):
    t = get_csrf(client, "/admin")
    assert client.post("/admin/sample-orders", data={"csrf_token": t}).status_code == 403
    assert client.post("/admin/clear-samples", data={"csrf_token": t}).status_code == 403


def test_admin_login_throttles(client):
    for _ in range(5):
        login(client, "bad")
    assert login(client).status_code == 400   # locked even with the right password


def test_dashboard_uses_real_orders_and_sample_data_is_labelled(client, app):
    token = get_csrf(client)
    client.post("/order", data=good_form(token, kits=["study"]))
    client.post("/order", data=good_form(token, kits=["study", "clean"], name="Second Student"))
    login(client)
    html = client.get("/admin").get_data(as_text=True)
    assert "$87" in html and "Study Kit" in html and "SAMPLE" not in html
    t = get_csrf(client, "/admin")
    assert client.post("/admin/sample-orders", data={"csrf_token": t}).status_code == 303
    html = client.get("/admin").get_data(as_text=True)
    assert html.count('class="chip-sample"') >= 9 and "[SAMPLE]" in html
    assert db.list_orders(app.config["DATABASE"], include_samples=False).__len__() == 2
    assert "SAMPLE" not in client.get("/admin?samples=0").get_data(as_text=True).split("All orders")[1]
    client.post("/admin/clear-samples", data={"csrf_token": t})
    assert len(db.list_orders(app.config["DATABASE"])) == 2   # real orders survive


def test_most_popular_kit(client, app):
    for ids in (["sleep"], ["sleep", "bath"], ["bath", "sleep", "study"]):
        db.insert_order(app.config["DATABASE"], name="N N", email="a@b.co", hall="Burch Hall", room="1",
                        move_in="2030-01-01", kit_ids=ids, total=100, savings=10)
    login(client)
    html = client.get("/admin").get_data(as_text=True)
    assert re.search(r"Most popular kit</div><div class=\"num\">(Sleep|Bath) Kit", html)


def test_home_delivery_order_works(client, app):
    token = get_csrf(client)
    data = good_form(token, delivery="home", street="123 Main St", city="Austin", state="tx", zip="78701")
    data.pop("hall", None); data.pop("room", None)
    r = client.post("/order", data=data)
    assert r.status_code == 303
    page = client.get(r.headers["Location"]).get_data(as_text=True)
    assert "123 Main St, Austin, TX 78701" in page and "room (home)" not in page
    admin = db.list_orders(app.config["DATABASE"])[0]
    assert admin["room"] == "(home)"


def test_home_delivery_validation(client, app):
    token = get_csrf(client)
    base = dict(delivery="home", street="123 Main St", city="Austin", state="TX", zip="78701")
    for bad in (dict(street=""), dict(city="<b>"), dict(state="Texas"), dict(zip="1234"), dict(zip="abcde")):
        d = good_form(token, **{**base, **bad}); d.pop("hall", None); d.pop("room", None)
        assert client.post("/order", data=d).status_code == 422, bad
