"""Record the Ghostwire demo video by driving the real app, with narration timed to each scene.

usage: python video/record.py BASE_URL OUT_DIR
  1. edge-tts narrates each scene of video/scenes.json
  2. Playwright drives the app; CDP screencast frames are kept with wall-clock timestamps
  3. ffmpeg builds a constant 30 fps video and lays the narration under it -> OUT_DIR/demo.mp4 (+ demo.srt)
Captions are drawn on the page (bottom bar), so the video and the .srt say the same thing.
"""
import sys, os, json, time, subprocess, re, base64
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1].rstrip("/") + "/", os.path.abspath(sys.argv[2])
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
W, H = 1280, 800
EDGE = os.path.expanduser("~/miniconda3/bin/edge-tts")
VOICE = "en-US-AndrewNeural"
CHROME = os.path.expanduser("~/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome")
scenes = json.load(open(os.path.join(HERE, "scenes.json")))
for s in scenes:
    mp3 = os.path.join(OUT, f"tts_{s['id']}.mp3")
    if not os.path.exists(mp3):
        subprocess.run([EDGE, "--voice", VOICE, "--rate=+2%", "--text", s["say"], "--write-media", mp3], check=True, capture_output=True)
    s["dur"] = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3], capture_output=True, text=True).stdout.strip())
    print(s["id"], round(s["dur"], 1), flush=True)

OVERLAY = """
(() => { if (document.getElementById('demo-cap')) return;
  const st = document.createElement('style');
  st.textContent = `#demo-cap{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:1040px;width:max-content;background:rgba(25,31,40,.88);color:#fff;font:600 21px/1.4 -apple-system,Segoe UI,sans-serif;padding:12px 22px;border-radius:14px;z-index:2147483646;text-align:center;pointer-events:none}
  #demo-cap:empty{display:none} #demo-cur{position:fixed;left:640px;top:400px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(49,130,246,.35);border:2px solid #3182f6;z-index:2147483647;pointer-events:none;transition:left .55s ease,top .55s ease}`;
  document.documentElement.appendChild(st);
  const c = document.createElement('div'); c.id = 'demo-cap'; document.documentElement.appendChild(c);
  const k = document.createElement('div'); k.id = 'demo-cur'; document.documentElement.appendChild(k);
})()"""
srt, PUMP = [], [None]
t0 = None


def now(): return time.monotonic() - t0
def nap(sec=0.05):
    PUMP[0].wait_for_timeout(int(sec * 1000)) if PUMP[0] else time.sleep(sec)


def cap(pg, text):
    pg.evaluate(OVERLAY); pg.evaluate("t => { document.getElementById('demo-cap').textContent = t }", text)


def chunks(text):
    parts = re.split(r"(?<=[.!?:])\s+", text); out, cur = [], ""
    for p in parts:
        if len(cur) + len(p) > 110 and cur: out.append(cur); cur = p
        else: cur = (cur + " " + p).strip()
    return out + ([cur] if cur else [])


def scene(pg, sid, actions):
    s = next(x for x in scenes if x["id"] == sid); start = now(); s["start"] = start
    parts = chunks(s["say"]); total = sum(len(p) for p in parts); marks, acc = [], 0
    for p in parts: marks.append((start + s["dur"] * acc / total, p)); acc += len(p)
    st = {"i": 0}
    def tick():
        while st["i"] < len(marks) and now() >= marks[st["i"]][0]:
            cap(pg, marks[st["i"]][1]); st["i"] += 1
    tick(); actions(tick)
    while now() < start + s["dur"] + 0.6: tick(); nap()
    for k, (t, p) in enumerate(marks):
        srt.append((t, marks[k + 1][0] if k + 1 < len(marks) else start + s["dur"] + 0.3, p))


def wait(sec, tick):
    t = time.monotonic()
    while time.monotonic() - t < sec: tick(); nap(0.05)


def move(pg, sel, tick, dx=None, dy=None):
    box = pg.locator(sel).first.bounding_box()
    x = box["x"] + (box["width"] / 2 if dx is None else dx); y = box["y"] + (box["height"] / 2 if dy is None else dy)
    pg.evaluate(OVERLAY)
    pg.evaluate("([x,y]) => { const c = document.getElementById('demo-cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }", [x, y])
    wait(0.65, tick); return x, y


def click(pg, sel, tick, pause=0.5, dx=None, dy=None):
    x, y = move(pg, sel, tick, dx, dy)
    if dx is None: pg.locator(sel).first.click()
    else:  # re-measure after the cursor animation: a smooth scroll may still have been moving the page
        box = pg.locator(sel).first.bounding_box(); pg.mouse.click(box["x"] + dx, box["y"] + (box["height"] / 2 if dy is None else dy))
    wait(pause, tick)


def scroll_to(pg, y, tick, sec=0.8):
    pg.evaluate("y => window.scrollTo({top: y, behavior: 'smooth'})", y); wait(sec, tick)


CARD = """<html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#fff;font-family:Pretendard,-apple-system,Segoe UI,sans-serif;color:#191f28">
<div style="max-width:1040px;padding:40px">%s</div></body></html>"""
TITLE = CARD % """<div style="font-size:26px;font-weight:700;color:#3182f6;margin-bottom:24px">Ghostwire</div>
<div style="font-size:62px;font-weight:800;line-height:1.12;letter-spacing:-.03em">Same score.<br><span style="color:#3182f6">Different minds.</span></div>
<div style="font-size:22px;color:#6b7684;margin-top:26px">A circuits diagnosis that runs the model in a learner's head next to real physics. ConstructEd 2026.</div>"""
CLOSE = CARD % """<div style="font-size:26px;font-weight:700;color:#3182f6;margin-bottom:24px">Ghostwire</div>
<div style="font-size:50px;font-weight:800;line-height:1.2;letter-spacing:-.03em">Grades tell you how many.<br><span style="color:#8b5cf6">Ghostwire tells you which idea.</span></div>
<div style="font-size:22px;color:#6b7684;margin-top:26px">ghostwire-circuits.pages.dev · github.com/pineapplesour/ghostwire<br>Free, open source, runs in the browser. Evaluation so far uses simulated learners.</div>"""

ANSWER = """async ([scope]) => { const m = await import('./src/circuit.js'); const D = window.__gw.D;
  const it = scope === 'q' ? D.cur : scope === 'c' ? D.conflict : D.tItems[D.tk]; return m.predict(it, {USE: true}); }"""
def pick(pg, scope, tick, pause=0.8):
    v = pg.evaluate(ANSWER, [scope]); click(pg, f"#{scope}Opts .opt[data-v='{v}']", tick, pause)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME)
    ctx = b.new_context(viewport={"width": W, "height": H})
    pg = ctx.new_page(); PUMP[0] = pg
    fdir = os.path.join(OUT, "frames"); os.makedirs(fdir, exist_ok=True)
    for f in os.listdir(fdir): os.remove(os.path.join(fdir, f))
    frames = []; cdp = ctx.new_cdp_session(pg)
    def on_frame(ev):
        fn = os.path.join(fdir, f"{len(frames):05d}.jpg")
        open(fn, "wb").write(base64.b64decode(ev["data"])); frames.append((time.monotonic(), fn))  # receipt time: WSL wall clock can jump
        try: cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})
        except Exception: pass
    cdp.on("Page.screencastFrame", on_frame)
    pg.set_content(TITLE)
    cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92, "maxWidth": W, "maxHeight": H, "everyNthFrame": 1})
    t0 = time.monotonic()
    scene(pg, "title", lambda tick: None)

    def problem(tick):
        pg.goto(BASE + "#home"); pg.wait_for_function("document.getElementById('kAdaptive').textContent !== '-'")
        pg.add_style_tag(content=".foot{display:none}")
        wait(1.0, tick); scroll_to(pg, 470, tick, 1.2)
        for k in range(1, 5): move(pg, f"#homeMinds .mind:nth-of-type({k})", tick); wait(2.6, tick)
    scene(pg, "problem", problem)

    def audit(tick):
        click(pg, "nav a[data-go=lab]", tick, pause=1.0)
        y = pg.evaluate("document.getElementById('audit').getBoundingClientRect().top + scrollY - 160"); scroll_to(pg, y, tick, 1.2)
        for k in (2, 3, 4): move(pg, f"#audit .au:nth-of-type({k})", tick); wait(1.6, tick)
    scene(pg, "audit", audit)

    def ask(tick):
        click(pg, "nav a[data-go=diagnose]", tick, pause=0.8)
        click(pg, "#think summary", tick, pause=0.5)
        for k in range(3):
            pick(pg, "q", tick, 1.0)
            if k == 0: scroll_to(pg, 600, tick, 1.0); move(pg, "#thinkBody .why:last-child", tick); wait(2.5, tick); scroll_to(pg, 0, tick, 0.8)
            click(pg, "#qNext", tick, pause=1.2)
        while pg.is_visible("#qView"):
            pick(pg, "q", tick, 0.5); click(pg, "#qNext", tick, pause=0.6)
    scene(pg, "ask", ask)

    def result(tick):
        scroll_to(pg, 0, tick, 0.5); move(pg, "#rLead", tick); wait(2.5, tick); move(pg, "#rFacets .fc.held", tick)
    scene(pg, "result", result)

    def ghost(tick):
        y = pg.evaluate("document.getElementById('conflict').getBoundingClientRect().top + scrollY - 70"); scroll_to(pg, y, tick, 1.2)
        wait(2.0, tick); pick(pg, "c", tick, 1.0)
        y = pg.evaluate("document.getElementById('cReveal').getBoundingClientRect().top + scrollY - 70"); scroll_to(pg, y, tick, 1.2)
        move(pg, "#cGhost", tick); wait(5, tick); move(pg, "#cReal", tick); wait(4, tick)
        y = pg.evaluate("document.getElementById('cExplain').getBoundingClientRect().top + scrollY - 300"); scroll_to(pg, y, tick, 1.0)
    scene(pg, "ghost", ghost)

    def transfer(tick):
        click(pg, "#cGo", tick, pause=1.5)
        for k in range(2):
            pick(pg, "t", tick, 0.8); click(pg, "#tNext", tick, pause=1.2)
        move(pg, "#repBody", tick)
    scene(pg, "transfer", transfer)

    def lab(tick):
        click(pg, "nav a[data-go=lab]", tick, pause=1.0)
        click(pg, "#labToggles .tg:nth-of-type(3)", tick, pause=1.5)
        click(pg, "#labToggles .tg:nth-of-type(2)", tick, pause=1.5)
        click(pg, "#labCircuits .chip:nth-of-type(5)", tick, pause=1.5)
    scene(pg, "lab", lab)

    def evidence(tick):
        click(pg, "nav a[data-go=evidence]", tick, pause=1.2)
        move(pg, "#curve", tick, dx=500, dy=60); wait(5, tick)
        move(pg, "#curve", tick, dx=650, dy=150); wait(4, tick)
        y = pg.evaluate("document.getElementById('bars').getBoundingClientRect().top + scrollY - 140"); scroll_to(pg, y, tick, 1.2)
        wait(4, tick); y = pg.evaluate("document.getElementById('method').getBoundingClientRect().top + scrollY + 380"); scroll_to(pg, y, tick, 1.2)
    scene(pg, "evidence", evidence)

    scene(pg, "close", lambda tick: pg.set_content(CLOSE))
    wait(1.5, lambda: None)
    t_end = time.monotonic()
    cdp.send("Page.stopScreencast"); ctx.close(); b.close()

keep = sorted(frames)
seq = os.path.join(OUT, "seq"); os.makedirs(seq, exist_ok=True)
for f in os.listdir(seq): os.remove(os.path.join(seq, f))
j, nout = 0, int((t_end - t0) * 30)
for k in range(nout):
    t = t0 + k / 30
    while j + 1 < len(keep) and keep[j + 1][0] <= t: j += 1
    os.symlink(keep[j][1], os.path.join(seq, f"{k:06d}.jpg"))
vid = os.path.join(OUT, "screen.mp4")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "30", "-i", os.path.join(seq, "%06d.jpg"), "-vf", f"scale={W}:{H}",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", vid], check=True)


def ts(t):
    t = max(t, 0); h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")


with open(os.path.join(OUT, "demo.srt"), "w") as f:
    for i, (a, bb, txt) in enumerate(srt, 1): f.write(f"{i}\n{ts(a)} --> {ts(bb)}\n{txt}\n\n")
inputs, fl = ["-i", vid], []
for k, s in enumerate(scenes):
    inputs += ["-i", os.path.join(OUT, f"tts_{s['id']}.mp3")]; fl.append(f"[{k + 1}:a]adelay={int(s['start'] * 1000)}:all=1[a{k}]")
mix = "".join(f"[a{k}]" for k in range(len(scenes))) + f"amix=inputs={len(scenes)}:normalize=0,loudnorm=I=-16:TP=-1.5[a]"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(fl) + ";" + mix, "-map", "0:v", "-map", "[a]",
                "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "160k",
                os.path.join(OUT, "demo.mp4")], check=True)
json.dump([{k: s[k] for k in ("id", "say", "start", "dur")} for s in scenes], open(os.path.join(OUT, "timeline.json"), "w"), indent=1)
print("done", os.path.join(OUT, "demo.mp4"), round(t_end - t0, 1), "s")
