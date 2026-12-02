"""Dàn trang các bài nguồn bằng Verovio, chụp ra PNG bằng Edge headless, rút nhãn đầu nốt từ SVG.

    python vision/render.py            # -> data/omr/pages/<score_id>__<variant>.png + .json

Mỗi trang có: ảnh sạch, danh sách hệ khuông (5 dòng kẻ) và nốt (lớp, tâm, hộp, cao độ, trường độ, ô nhịp).
Cao độ được suy từ hình học SVG rồi ĐỐI CHIẾU với MusicXML gốc; lệch là dừng ngay.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

import verovio

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "omr" / "sources"
PAGES = ROOT / "data" / "omr" / "pages"
EDGE = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"]
FONTS = ["Leipzig", "Bravura", "Gootville"]
HEAD = {"E0A4": ("filled_head", 1), "E0A3": ("hollow_head", 2), "E0A2": ("whole_head", 4)}
NS = {"s": "http://www.w3.org/2000/svg", "x": "http://www.w3.org/1999/xlink"}
STEPS = "CDEFGAB"


def edge_exe():
    for p in EDGE:
        if Path(p).exists():
            return p
    sys.exit("Không thấy Microsoft Edge để chụp SVG ra PNG.")


# ---------- bbox của glyph từ đường path ----------
def path_bbox(d):
    toks = re.findall(r"[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?", d)
    xs, ys = [], []
    i, cx, cy, cmd = 0, 0.0, 0.0, None

    def num():
        nonlocal i
        v = float(toks[i]); i += 1; return v
    while i < len(toks):
        if re.match(r"[A-Za-z]", toks[i]):
            cmd = toks[i]; i += 1
            if cmd in "zZ":
                continue
        rel = cmd.islower(); c = cmd.upper()
        if c in "ML":
            x, y = num(), num()
            if rel: x += cx; y += cy
            cx, cy = x, y; xs.append(x); ys.append(y)
        elif c == "H":
            x = num(); cx = x + cx if rel else x; xs.append(cx); ys.append(cy)
        elif c == "V":
            y = num(); cy = y + cy if rel else y; xs.append(cx); ys.append(cy)
        elif c == "C":
            pts = [(num(), num()) for _ in range(3)]
            if rel: pts = [(px + cx, py + cy) for px, py in pts]
            for px, py in pts: xs.append(px); ys.append(py)
            cx, cy = pts[-1]
        elif c in "SQ":
            pts = [(num(), num()) for _ in range(2)]
            if rel: pts = [(px + cx, py + cy) for px, py in pts]
            for px, py in pts: xs.append(px); ys.append(py)
            cx, cy = pts[-1]
        else:
            raise ValueError(f"lệnh path chưa hỗ trợ: {cmd}")
    return min(xs), min(ys), max(xs), max(ys)


def parse_tr(t):
    tx = ty = 0.0; sx = sy = 1.0
    m = re.search(r"translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)", t or "")
    if m: tx, ty = float(m[1]), float(m[2])
    m = re.search(r"scale\(\s*([-\d.]+)(?:[ ,]+([-\d.]+))?\s*\)", t or "")
    if m: sx = float(m[1]); sy = float(m[2]) if m[2] else sx
    return tx, ty, sx, sy


def parse_svg(svg_text):
    root = ET.fromstring(svg_text)
    wpx = float(root.get("width").replace("px", "")); hpx = float(root.get("height").replace("px", ""))
    inner = next(e for e in root.iter("{%s}svg" % NS["s"]) if e.get("class") == "definition-scale")
    vb = [float(v) for v in inner.get("viewBox").split()]
    k = wpx / vb[2]
    glyph = {}
    for g in root.find("s:defs", NS):
        gid = g.get("id").split("-")[0]
        p = g.find("s:path", NS)
        if gid in HEAD and p is not None:
            x0, y0, x1, y1 = path_bbox(p.get("d"))
            # path có transform scale(1,-1): lật trục y
            glyph[gid] = (x0, -y1, x1, -y0)

    systems = []

    def walk(el, ox, oy, ctx):
        tx, ty, _, _ = parse_tr(el.get("transform")) if el.tag.endswith("}g") else (0, 0, 1, 1)
        ox, oy = ox + tx, oy + ty
        cls = el.get("class")
        if cls == "system":
            systems.append({"staff": None, "notes": [], "bars": [], "measures": []}); ctx = dict(ctx, sys=systems[-1])
        elif cls == "measure" and "sys" in ctx:
            ctx["sys"]["measures"].append({"notes": []}); ctx = dict(ctx, meas=ctx["sys"]["measures"][-1])
        elif cls == "staff" and "sys" in ctx:
            ys = [float(re.search(r"M[-\d.]+ ([-\d.]+)", p.get("d"))[1]) for p in el.findall("s:path", NS)]
            xs = [float(re.search(r"M([-\d.]+) ", p.get("d"))[1]) for p in el.findall("s:path", NS)]
            xe = [float(re.search(r"L([-\d.]+) ", p.get("d"))[1]) for p in el.findall("s:path", NS)]
            if len(ys) == 5 and ctx["sys"]["staff"] is None:
                ctx["sys"]["staff"] = {"y": [(y + oy) * k for y in ys], "x0": (min(xs) + ox) * k}
            if ctx["sys"]["staff"] is not None:
                ctx["sys"]["staff"]["x1"] = max(ctx["sys"]["staff"].get("x1", 0), (max(xe) + ox) * k)
        elif cls == "barLine" and "sys" in ctx:
            xs = [float(re.search(r"M([-\d.]+) ", p.get("d"))[1]) for p in el.iter("{%s}path" % NS["s"]) if p.get("d")]
            if xs: ctx["sys"]["bars"].append((min(xs) + ox) * k)
        elif cls == "note" and "sys" in ctx and "meas" in ctx:
            use = next(u for u in el.iter("{%s}use" % NS["s"]) if True)
            gid = use.get("{%s}href" % NS["x"]).lstrip("#").split("-")[0]
            if gid in glyph:
                ux, uy, sx, sy = parse_tr(use.get("transform"))
                bx0, by0, bx1, by1 = glyph[gid]
                x0, x1 = (ox + ux + bx0 * sx) * k, (ox + ux + bx1 * sx) * k
                y0, y1 = (oy + uy + by0 * sy) * k, (oy + uy + by1 * sy) * k
                ctx["meas"]["notes"].append({"cls": HEAD[gid][0], "dur": HEAD[gid][1], "x0": x0, "y0": y0, "x1": x1, "y1": y1})
            return
        for ch in el:
            walk(ch, ox, oy, ctx)
    walk(inner, 0, 0, {})
    return wpx, hpx, systems


def pitch_from_y(cy, ys):
    """Dòng dưới cùng của khoá Sol = E4; mỗi nửa khoảng cách dòng = một bậc."""
    ss = (ys[4] - ys[0]) / 4
    step = round((ys[4] - cy) / (ss / 2))
    d = 2 + 7 * 4 + step          # E4 là bậc diatonic 30 (C0=0)
    return STEPS[d % 7], d // 7


def source_notes(path):
    out = []
    for n in ET.parse(path).getroot().iter("note"):
        p = n.find("pitch")
        out.append((p.findtext("step"), int(p.findtext("octave")), int(n.findtext("duration"))))
    return out


def rasterize(svg_path, png_path, w, h):
    html = Path(str(svg_path) + ".html")
    html.write_text(f'<!doctype html><body style="margin:0;background:#fff"><img src="{svg_path.name}" width="{w}" height="{h}" style="display:block"></body>', encoding="utf-8")
    png_path.unlink(missing_ok=True)
    r = None
    for attempt in range(4):              # Edge headless đôi khi thoát sớm: thử lại với hồ sơ mới
        prof = tempfile.mkdtemp(prefix="ai20k-edge-")   # hồ sơ riêng mỗi lần, tránh gắn vào Edge đang mở
        cmd = [edge_exe(), "--headless=new", "--disable-gpu", f"--user-data-dir={prof}", "--no-first-run", "--hide-scrollbars",
               "--force-device-scale-factor=1", f"--window-size={w},{h}", f"--screenshot={png_path}", html.as_uri()]
        try:
            r = subprocess.run(cmd, capture_output=True, timeout=90)
            for _ in range(80):           # Edge có thể ghi tệp ngay sau khi tiến trình cha thoát
                if png_path.exists() and png_path.stat().st_size > 0:
                    time.sleep(0.3)
                    break
                time.sleep(0.25)
        finally:
            shutil.rmtree(prof, ignore_errors=True)
        if png_path.exists():
            break
    else:
        raise RuntimeError(f"Edge không tạo được {png_path.name}: {r.stderr.decode(errors='replace')[-300:] if r else ''}")
    for _ in range(20):                   # Edge có thể còn giữ tệp vài trăm ms
        try:
            html.unlink(); break
        except PermissionError:
            time.sleep(0.3)


def render_source(sid, variant, font, scale, width_px):
    tk = verovio.toolkit()
    tk.setOptions({"pageWidth": int(width_px * 100 / scale), "pageHeight": 6000, "scale": scale, "adjustPageHeight": True,
                   "header": "none", "footer": "none", "font": font, "breaks": "auto", "pageMarginLeft": 60, "pageMarginRight": 60,
                   "pageMarginTop": 80, "pageMarginBottom": 80})
    if not tk.loadFile(str(SRC / f"{sid}.musicxml")):
        raise RuntimeError(f"Verovio không đọc được {sid}")
    if tk.getPageCount() != 1:
        raise RuntimeError(f"{sid}/{variant}: cần 1 trang, được {tk.getPageCount()}")
    svg = tk.renderToSVG(1)
    PAGES.mkdir(parents=True, exist_ok=True)
    stem = f"{sid}__{variant}"
    svg_path = PAGES / f"{stem}.svg"
    svg_path.write_text(svg, encoding="utf-8")
    wpx, hpx, systems = parse_svg(svg)
    rasterize(svg_path, PAGES / f"{stem}.png", int(wpx), int(hpx))
    try:
        svg_path.unlink()
    except PermissionError:
        pass

    gt, mi = [], 0
    for si, s in enumerate(systems):
        if s["staff"] is None:
            continue
        for m in s["measures"]:
            mi += 1
            for n in sorted(m["notes"], key=lambda n: n["x0"]):
                cx, cy = (n["x0"] + n["x1"]) / 2, (n["y0"] + n["y1"]) / 2
                step, octave = pitch_from_y(cy, s["staff"]["y"])
                gt.append({"system": si, "measure": mi, "cls": n["cls"], "dur": n["dur"], "step": step, "octave": octave,
                           "cx": cx, "cy": cy, "w": n["x1"] - n["x0"], "h": n["y1"] - n["y0"]})
    exp = source_notes(SRC / f"{sid}.musicxml")
    got = [(g["step"], g["octave"], g["dur"]) for g in gt]
    if exp != got:
        raise RuntimeError(f"{stem}: nhãn từ hình học khác MusicXML\n  XML: {exp[:8]}\n  SVG: {got[:8]}")
    doc = {"score_id": sid, "variant": variant, "font": font, "scale": scale, "width": int(wpx), "height": int(hpx),
           "systems": [{"index": i, "staff_y": s["staff"]["y"], "x0": s["staff"]["x0"], "x1": s["staff"]["x1"], "bars": sorted(s["bars"])}
                       for i, s in enumerate(systems) if s["staff"]],
           "notes": gt}
    (PAGES / f"{stem}.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    return doc


def main():
    sources = json.loads((ROOT / "data" / "omr" / "sources.json").read_text(encoding="utf-8"))
    n = 0
    for si, s in enumerate(sources):
        for vi in range(3):
            font = FONTS[(si + vi) % 3]
            scale = [80, 95, 110][(si * 2 + vi) % 3]
            width_px = [820, 940, 1060][(si + 2 * vi) % 3]
            doc = render_source(s["score_id"], f"v{vi}", font, scale, width_px)
            n += 1
            print(f"{s['score_id']}/v{vi} {font} scale={scale} {doc['width']}x{doc['height']} hệ={len(doc['systems'])} nốt={len(doc['notes'])}")
    for f in list(PAGES.glob("*.svg")) + list(PAGES.glob("*.html")):   # dọn tệp trung gian
        try:
            f.unlink()
        except PermissionError:
            pass
    print(f"Xong {n} trang")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
