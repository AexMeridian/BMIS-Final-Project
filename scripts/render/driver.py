"""Render helper: serves scene.html, drives Edge (software WebGL), returns PNG bytes for a job."""
import base64, contextlib, functools, http.server, io, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent

@contextlib.contextmanager
def session(port=8765):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(HERE))
    handler.log_message = lambda *a, **k: None
    handler.log_error = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        page = b.new_page(viewport={"width": 1600, "height": 1200})
        logs = []
        page.on("console", lambda m: logs.append(m.text))
        page.on("pageerror", lambda e: logs.append("PAGEERROR " + str(e)))
        page.goto(f"http://127.0.0.1:{port}/scene.html")
        try:
            page.wait_for_function("window.ready === true", timeout=20000)
        except Exception:
            print("\n".join(logs[-20:])); raise
        def render(job):
            url = page.evaluate("job => window.renderJob(job)", job)
            return base64.b64decode(url.split(",", 1)[1])
        try:
            yield page, render
        finally:
            b.close(); srv.shutdown()
