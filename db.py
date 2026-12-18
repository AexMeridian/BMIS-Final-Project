"""SQLite helpers. Every query uses ? placeholders (parameterized)."""
import json
import random
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone

SCHEMA = """
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT NOT NULL UNIQUE,
    order_no TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    hall TEXT NOT NULL,
    room TEXT NOT NULL,
    move_in TEXT NOT NULL,
    kits TEXT NOT NULL,
    total_cents INTEGER NOT NULL,
    savings_cents INTEGER NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
"""


def connect(path):
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(path):
    with connect(path) as c:
        c.executescript(SCHEMA)


def _new_order_no(conn):
    while True:
        no = f"BB-{random.randint(10000, 99999)}"
        if not conn.execute("SELECT 1 FROM orders WHERE order_no = ?", (no,)).fetchone():
            return no


def insert_order(path, *, name, email, hall, room, move_in, kit_ids,
                 total, savings, is_sample=False, created_at=None):
    created_at = created_at or datetime.now(timezone.utc).isoformat(timespec="seconds")
    with connect(path) as c:
        token = secrets.token_urlsafe(16)
        order_no = _new_order_no(c)
        c.execute(
            "INSERT INTO orders (token, order_no, name, email, hall, room, move_in, kits,"
            " total_cents, savings_cents, is_sample, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (token, order_no, name, email, hall, room, move_in, json.dumps(kit_ids),
             total, savings, 1 if is_sample else 0, created_at))
    return token, order_no


def get_by_token(path, token):
    with connect(path) as c:
        row = c.execute("SELECT * FROM orders WHERE token = ?", (token,)).fetchone()
    return _row(row) if row else None


def list_orders(path, include_samples=True, limit=200):
    sql = "SELECT * FROM orders"
    if not include_samples:
        sql += " WHERE is_sample = 0"
    sql += " ORDER BY id DESC LIMIT ?"
    with connect(path) as c:
        return [_row(r) for r in c.execute(sql, (limit,)).fetchall()]


def _row(r):
    d = dict(r)
    d["kits"] = json.loads(d["kits"])
    return d


def clear_samples(path):
    with connect(path) as c:
        c.execute("DELETE FROM orders WHERE is_sample = ?", (1,))


SAMPLE_PEOPLE = [
    ("Ava Thompson", "Eastside University, Birch Hall", "214"), ("Marcus Lee", "Cascade College, Pine Hall", "331"),
    ("Priya Patel", "Lakeview University, Harbor Hall", "108"), ("Jordan Ruiz", "Summit State, Ridge Hall", "422"),
    ("Sam Okafor", "Riverbend College, Oak Hall", "305"), ("Lily Chen", "Northgate University, Cedar Hall", "117"),
    ("Noah Becker", "Valley State, Elm Hall", "260"), ("Emma Larsen", "Westfield College, Maple Hall", "412"),
]
SAMPLE_KITS = [["bundle"], ["sleep", "bath"], ["bundle"], ["study", "laundry"],
               ["sleep", "kitchen", "clean"], ["bundle"], ["sleep"], ["bath", "study"]]


def add_sample_orders(path, price_selection, move_in):
    """Insert clearly flagged sample orders (is_sample=1)."""
    now = datetime.now(timezone.utc)
    for n, ((name, hall, room), ids) in enumerate(zip(SAMPLE_PEOPLE, SAMPLE_KITS)):
        p = price_selection(ids)
        insert_order(path, name=f"[SAMPLE] {name}",
                     email=f"sample{n + 1}@example.com", hall=hall, room=room,
                     move_in=move_in, kit_ids=p["ids"], total=p["total"],
                     savings=p["save"], is_sample=True,
                     created_at=(now - timedelta(hours=n * 5 + 1)).isoformat(timespec="seconds"))
