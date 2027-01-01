"""Drive the demo page in a real Chrome and photograph what it draws.

The cloud browser cannot reach this machine's localhost, so this runs a local
server and a headless Chrome through playwright:

    python3 scripts/demo_check.py [--demo demo] [--out /tmp/shots] [--sliders jaw=2.4,cheek=1.2]

Chrome is launched with --enable-unsafe-swiftshader so WebGL works without a GPU.
Every run writes: one shot per preset, one per slider extreme, the exported GLB
and a summary line per step. Non-zero exit means the page failed to load, a
control did not respond, or the export was missing NORMAL.
"""
import argparse, http.server, json, os, socketserver, subprocess, sys, threading, time

def serve(root, port=0):
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=root, **k)
        def log_message(self, *a):
            pass
    httpd = socketserver.TCPServer(("127.0.0.1", port), H)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port

def glb_attrs(path):
    import trimesh
    s = trimesh.load(path, process=False)
    out = []
    for k, g in s.geometry.items():
        attrs = []
        try:
            if len(g.vertex_normals) == len(g.vertices):
                attrs.append("NORMAL")
        except Exception:
            pass
        try:
            if g.visual.kind == "vertex":
                attrs.append("COLOR_0")
        except Exception:
            pass
        out.append((k, len(g.vertices), len(g.faces), attrs))
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--demo", default="demo")
    ap.add_argument("--out", default="/tmp/shots")
    ap.add_argument("--sliders", default="")
    ap.add_argument("--width", type=int, default=1280)
    ap.add_argument("--height", type=int, default=820)
    ap.add_argument("--timeout", type=float, default=90.0)
    a = ap.parse_args()

    demo = os.path.abspath(a.demo)
    os.makedirs(a.out, exist_ok=True)
    httpd, port = serve(demo)
    base = f"http://127.0.0.1:{port}/"
    print("serving", demo, "at", base)

    from playwright.sync_api import sync_playwright
    failures = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            channel="chrome",
            args=["--enable-unsafe-swiftshader", "--use-gl=angle",
                  "--use-angle=swiftshader", "--no-sandbox"],
        )
        page = browser.new_page(viewport={"width": a.width, "height": a.height})
        logs = []
        page.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        page.on("pageerror", lambda e: logs.append(f"pageerror: {e}"))
        page.goto(base, wait_until="load")

        # wait for the page to finish building the scene
        t0 = time.time()
        status = ""
        while time.time() - t0 < a.timeout:
            status = page.inner_text("#status")
            if "loading" not in status.lower():
                break
            page.wait_for_timeout(500)
        print("status:", status)
        if "loading" in status.lower():
            failures.append(f"page never finished loading (status: {status})")
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{a.out}/00-default.png")

        presets = page.eval_on_selector_all("#presets button", "els => els.map(e => e.textContent)")
        print("presets:", presets)
        if not presets:
            failures.append("no preset buttons")
        for i, name in enumerate(presets):
            page.eval_on_selector_all("#presets button", f"els => els[{i}].click()")
            page.wait_for_timeout(700)
            page.screenshot(path=f"{a.out}/10-preset-{i:02d}-{name}.png")
            print("  shot preset", i, name)

        # a slider at its maximum, and one at its minimum, to show the geometry moves
        want = [s for s in a.sliders.split(",") if s]
        if not want:
            want = ["jaw=max", "cheek=max"]
        page.eval_on_selector_all("#presets button", "els => els[0].click()")
        page.wait_for_timeout(300)
        for spec in want:
            sid, _, val = spec.partition("=")
            ok = page.evaluate(
                """([sid, val]) => {
                    const el = document.getElementById(sid);
                    if (!el) return false;
                    el.value = (val === 'max') ? el.max : (val === 'min' ? el.min : val);
                    el.dispatchEvent(new Event('input', {bubbles:true}));
                    return true;
                }""", [sid, val])
            if not ok:
                failures.append(f"no slider #{sid}")
                continue
            page.wait_for_timeout(600)
            page.screenshot(path=f"{a.out}/20-slider-{sid}-{val}.png")
            print("  shot slider", sid, val)

        # export
        try:
            with page.expect_download(timeout=60000) as dl:
                page.click("#export")
            d = dl.value
            path = f"{a.out}/exported-{d.suggested_filename}"
            d.save_as(path)
            print("export:", d.suggested_filename, os.path.getsize(path), "bytes")
            attrs = glb_attrs(path)
            for name, nv, nf, at in attrs:
                print(f"  {name}: {nv} verts {nf} tris {at}")
            if not any("NORMAL" in at for _, _, _, at in attrs):
                failures.append("exported GLB has no NORMAL attribute")
        except Exception as e:
            failures.append(f"export failed: {e}")

        errs = [l for l in logs if l.startswith("pageerror") or l.startswith("error")]
        for l in logs:
            print("console:", l[:300])
        if errs:
            failures.append(f"{len(errs)} console error(s)")
        browser.close()
    httpd.shutdown()
    print("\nFAILURES:" if failures else "\nOK")
    for f in failures:
        print("  -", f)
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
