"""Start the site on a temp database, drive it in a real browser, screenshot every page,
and check the room builder + a full order. Run:  python scripts/screenshots.py
Needs: pip install playwright   (uses your installed Microsoft Edge or Chrome, no download)."""
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "screenshots"
OUT.mkdir(exist_ok=True)
PORT = 5057
BASE = f"http://127.0.0.1:{PORT}"
PW = "demo-password"
problems = []


def check(cond, msg):
    print(("  ok   " if cond else "  FAIL ") + msg)
    if not cond:
        problems.append(msg)


def money(t):
    return int(t.replace("$", "").replace(",", ""))


def main():
    tmp = tempfile.mkdtemp()
    env = dict(os.environ, PORT=str(PORT), BUNKBASICS_ADMIN_PASSWORD=PW,
               BUNKBASICS_DB=os.path.join(tmp, "shots.db"))
    srv = subprocess.Popen([sys.executable, str(ROOT / "app.py")], env=env, cwd=ROOT,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(BASE + "/", timeout=1)
                break
            except Exception:
                time.sleep(0.2)
        with sync_playwright() as p:
            try:
                browser = p.chromium.launch(channel="msedge")
            except Exception:
                browser = p.chromium.launch(channel="chrome")
            run(browser)
            browser.close()
    finally:
        srv.terminate()
    print("\nPROBLEMS:" if problems else "\nALL CHECKS PASSED", *problems, sep="\n  - ")
    return 1 if problems else 0


def run(browser):
    for label, vp, mobile in (("desk", {"width": 1440, "height": 900}, False),
                              ("phone", {"width": 390, "height": 844}, True)):
        print(f"\n=== {label} {vp['width']}x{vp['height']} ===")
        ctx = browser.new_context(viewport=vp, device_scale_factor=1 if not mobile else 2, is_mobile=mobile, has_touch=mobile)
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "422" not in m.text else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("requestfailed", lambda r: errors.append("failed " + r.url))
        external = []
        page.on("request", lambda r: external.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith("data:") else None)

        def shot(name, full=True):
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT / f"{label}-{name}.png"), full_page=full)

        def no_overflow(name):
            w = page.evaluate("document.documentElement.scrollWidth")
            check(w <= vp["width"] + 1, f"{name}: no horizontal overflow (scrollWidth {w})")

        # ---- home ----
        page.goto(BASE + "/")
        page.wait_for_load_state("networkidle")
        shot("home-full")
        no_overflow("home")
        page.evaluate("document.getElementById('builder-section').scrollIntoView()")
        shot("builder-empty", full=False)

        # add + remove every kit individually
        kits = ["sleep", "bath", "study", "kitchen", "laundry", "clean"]
        price = {k: money(page.locator(f'.kit-btn[data-kit="{k}"]').get_attribute("data-price")) for k in kits}
        sep = {k: money(page.locator(f'.kit-btn[data-kit="{k}"]').get_attribute("data-separate")) for k in kits}
        for k in kits:
            page.click(f'.kit-btn[data-kit="{k}"]')
            page.wait_for_timeout(1800)
            tot = money(page.inner_text("#total")); sav = money(page.inner_text("#saved"))
            check(tot == price[k] and sav == sep[k] - price[k], f"{k}: add -> total ${tot}, save ${sav}")
            shown = page.evaluate(f"document.querySelectorAll('#room .item.on[data-kit=\"{k}\"]').length")
            total_items = page.evaluate(f"document.querySelectorAll('#room .item[data-kit=\"{k}\"]').length")
            check(shown == total_items and shown > 0, f"{k}: {shown}/{total_items} items placed")
            if k in ("sleep", "study"):
                page.evaluate("document.getElementById('builder-section').scrollIntoView()")
                shot(f"builder-{k}", full=False)
            page.click(f'.kit-btn[data-kit="{k}"]')
            page.wait_for_timeout(900)
            tot = money(page.inner_text("#total"))
            left = page.evaluate(f"document.querySelectorAll('#room .item.on[data-kit=\"{k}\"]').length")
            check(tot == 0 and left == 0, f"{k}: remove -> total ${tot}, {left} items left")
        # combination: 3 kits
        for k in ("sleep", "study", "clean"):
            page.click(f'.kit-btn[data-kit="{k}"]'); page.wait_for_timeout(250)
        page.wait_for_timeout(1500)
        exp = sum(price[k] for k in ("sleep", "study", "clean"))
        check(money(page.inner_text("#total")) == exp, f"3 kits total ${exp}")
        page.evaluate("document.getElementById('builder-section').scrollIntoView()")
        shot("builder-three", full=False)
        # night
        page.click("#daynight"); page.wait_for_timeout(1000)
        page.evaluate("document.getElementById('builder-section').scrollIntoView()")
        shot("builder-night-three", full=False)
        page.click("#daynight"); page.wait_for_timeout(500)
        # bundle
        page.click("#fill-btn")
        page.wait_for_timeout(1200)
        shot("builder-bundle-midway", full=False)
        page.wait_for_timeout(4500)
        check(money(page.inner_text("#total")) == 149 and money(page.inner_text("#saved")) == 116, "bundle: $149, save $116")
        check(page.evaluate("document.getElementById('room').classList.contains('lit')"), "bundle: lights are on")
        page.evaluate("document.getElementById('builder-section').scrollIntoView()")
        shot("builder-bundle-lit", full=False)
        page.click("#daynight"); page.wait_for_timeout(1300)
        page.evaluate("document.getElementById('builder-section').scrollIntoView()")
        shot("builder-bundle-night", full=False)
        page.click("#daynight")
        href = page.get_attribute("#order-btn", "href")
        check(href.endswith("?kits=bundle"), f"order link carries bundle ({href})")
        page.click("#fill-btn"); page.wait_for_timeout(1200)
        check(money(page.inner_text("#total")) == 0, "empty the room -> $0")
        # savings sections visible
        page.evaluate("document.getElementById('savings').scrollIntoView()")
        page.wait_for_timeout(1500); shot("savings", full=False)
        page.evaluate("document.getElementById('low-cost').scrollIntoView()")
        page.wait_for_timeout(1200); shot("lowcost", full=False)

        # ---- kits / about ----
        for path, name in (("/kits", "kits"), ("/about", "about")):
            page.goto(BASE + path); page.wait_for_load_state("networkidle"); shot(name); no_overflow(name)

        # ---- build room -> order (carry over) ----
        page.goto(BASE + "/")
        page.click('.kit-btn[data-kit="sleep"]'); page.click('.kit-btn[data-kit="bath"]'); page.wait_for_timeout(1500)
        page.click("#order-btn")
        page.wait_for_url("**/order?kits=*")
        check(page.is_checked('input[value="sleep"]') and page.is_checked('input[value="bath"]'), "order page carried over Sleep + Bath")
        shot("order-empty"); no_overflow("order")
        # validation: submit empty
        page.fill("#name", "Ava Thompson"); page.fill("#email", "ava@example.com")
        page.fill("#hall", "State University, Maple Hall"); page.fill("#room", "214")
        shot("order-filled")
        check(page.inner_text("#s-total") == "$78", "slip total $78 for Sleep+Bath")
        page.click('input[value="bundle"]'); page.wait_for_timeout(200)
        check(page.inner_text("#s-total") == "$149" and not page.is_checked('input[value="sleep"]'), "bundle replaces single kits on slip")
        page.click('input[value="bundle"]'); page.click('input[value="sleep"]'); page.click('input[value="bath"]')
        page.click('button[type=submit]')
        page.wait_for_url("**/confirmation/*")
        check("BB-" in page.inner_text(".order-no"), "confirmation shows order number " + page.inner_text(".order-no"))
        page.wait_for_timeout(300); shot("confirmation-early", full=False)
        page.wait_for_timeout(7500); shot("confirmation"); no_overflow("confirmation")
        check("$78" in page.inner_text("body"), "confirmation total $78")

        # server-side validation page
        page.goto(BASE + "/order")
        page.evaluate("sessionStorage.clear()")
        page.goto(BASE + "/order")
        page.evaluate("document.querySelector('#order-form').submit()")
        page.wait_for_load_state()
        shot("order-errors"); check("Pick at least one kit" in page.inner_text("body"), "server rejects empty order with message")

        # ---- admin ----
        page.goto(BASE + "/admin"); shot("admin-login", full=False)
        page.fill("#password", "wrong"); page.click('button[type=submit]')
        check("Incorrect password" in page.inner_text("body"), "wrong admin password refused")
        page.fill("#password", PW); page.click('button[type=submit]')
        page.wait_for_load_state()
        check("orders received" in page.inner_text("body").lower(), "admin sign-in works")
        page.click("text=Load sample orders"); page.wait_for_load_state()
        shot("admin"); no_overflow("admin")
        check("SAMPLE" in page.inner_text("body"), "sample orders are labelled")
        page.click("text=Delete sample orders"); page.wait_for_load_state()
        check("SAMPLE" not in page.inner_text("body"), "sample orders can be cleared")
        page.click("text=Load sample orders"); page.wait_for_load_state()

        check(not errors, f"no console/network errors {errors[:3]}")
        check(not external, f"no external requests {external[:3]}")
        ctx.close()

    # reduced motion + night restore
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    page = ctx.new_page(); page.goto(BASE + "/")
    page.click("#fill-btn"); page.wait_for_timeout(500)
    check(page.evaluate("document.querySelectorAll('#room .item.on').length") > 20, "reduced motion: whole room filled instantly")
    page.evaluate("document.getElementById('builder-section').scrollIntoView()")
    page.screenshot(path=str(OUT / "desk-reduced-motion.png"))
    ctx.close()


if __name__ == "__main__":
    sys.exit(main())
