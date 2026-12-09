"""End-to-end smoke test: walk the whole learner flow as a simulated 'current gets used up' learner, take screenshots.
usage: python e2e/smoke.py BASE_URL OUT_DIR [mind] [after]   (mind: facet names joined by +, default USE;
after=physics: answer the two new circuits like physics, i.e. a learner whose prediction changed)"""
import sys, os, json
from playwright.sync_api import sync_playwright
BASE, OUT = sys.argv[1].rstrip("/") + "/", sys.argv[2]
MIND = {f: True for f in (sys.argv[3] if len(sys.argv) > 3 else "USE").split("+") if f and f != "physics"}
AFTER = {} if len(sys.argv) > 4 and sys.argv[4] == "physics" else MIND
os.makedirs(OUT, exist_ok=True)
CHROME = os.path.expanduser("~/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome")
errors = []
def answer(pg, scope):
    mind = AFTER if scope == "t" else MIND
    v = pg.evaluate("""async ([mind, scope]) => { const m = await import('./src/circuit.js'); const D = window.__gw.D;
      const it = scope === 'q' ? D.cur : scope === 'c' ? D.conflict : D.tItems[D.tk]; return m.predict(it, mind); }""", [mind, scope])
    pg.click(f"#{scope}Opts .opt[data-v='{v}']")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME)
    for name, vp in [("desktop", {"width": 1280, "height": 860}), ("mobile", {"width": 390, "height": 844})]:
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if name == "mobile" else 1)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
        pg.on("console", lambda m: m.type == "error" and errors.append(f"{name} console: {m.text}"))
        pg.goto(BASE + "#home"); pg.add_style_tag(content=".top{position:static!important}")  # sticky header breaks full-page captures
        pg.wait_for_function("document.getElementById('kAdaptive').textContent !== '-'"); pg.wait_for_timeout(1200)
        pg.screenshot(path=f"{OUT}/{name}-1-home.png", full_page=True)
        pg.click("#startBtn"); pg.wait_for_selector("#qOpts .opt")
        if name == "desktop": pg.click("#think summary")
        n = 0
        while pg.is_visible("#qView"):
            answer(pg, "q"); n += 1
            if n == 2: pg.wait_for_timeout(400); pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=f"{OUT}/{name}-2-question.png", full_page=(name == "desktop"))
            pg.click("#qNext"); pg.wait_for_timeout(150)
        pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(300); pg.screenshot(path=f"{OUT}/{name}-3-result.png", full_page=(name == "desktop"))
        answer(pg, "c"); pg.wait_for_timeout(1500)
        pg.locator("#cReveal").scroll_into_view_if_needed(); pg.screenshot(path=f"{OUT}/{name}-4-ghost.png", full_page=False)
        pg.click("#cGo")
        while pg.is_visible("#transfer"):
            pg.wait_for_timeout(300); answer(pg, "t"); pg.click("#tNext")
        pg.wait_for_selector("#report:not([hidden])"); pg.wait_for_timeout(600)
        pg.locator("#report").scroll_into_view_if_needed(); pg.screenshot(path=f"{OUT}/{name}-5-report.png")
        summary = pg.evaluate("({head: document.getElementById('rHead').textContent, rep: document.getElementById('repHead').textContent, n: window.__gw.D.hist.length})")
        print(name, n, "diagnosis questions;", json.dumps(summary))
        pg.click("[data-go=lab]"); pg.wait_for_timeout(1200); pg.screenshot(path=f"{OUT}/{name}-6-lab.png", full_page=True)
        pg.click("[data-go=evidence]"); pg.wait_for_selector("#curve svg"); pg.wait_for_timeout(500); pg.screenshot(path=f"{OUT}/{name}-7-evidence.png", full_page=True)
        ctx.close()
    b.close()
print("errors:", errors or "none"); sys.exit(1 if errors else 0)
