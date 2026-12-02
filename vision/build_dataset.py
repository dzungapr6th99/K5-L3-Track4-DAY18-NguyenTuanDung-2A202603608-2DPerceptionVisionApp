"""Chia split theo bản nhạc gốc, làm nhiễu ảnh, cắt crop theo hệ và ghi dataset YOLO + manifest.

    python vision/build_dataset.py

Thứ tự bắt buộc: CHIA THEO BÀI TRƯỚC, rồi mới tăng cường và cắt crop. Mọi trang, biến thể và crop của
một bài nằm chung một split. Seed và danh sách bài mỗi split được ghi vào data/omr/split.json.
"""
from __future__ import annotations

import csv
import io
import json
import math
import random
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OMR = ROOT / "data" / "omr"
PAGES = OMR / "pages"
DS = OMR / "dataset"
EVAL = OMR / "eval"
CLASSES = ["filled_head", "hollow_head", "whole_head"]
SEED = 20260412
N_VAL, N_TEST_GEN = 3, 3          # + furusato-bars (bài thật) luôn ở test
MARGIN_SS = 6.0                   # biên trên/dưới khuông khi cắt crop, tính theo khoảng cách dòng kẻ


# ---------- chia split theo bài ----------
def assign_splits(sources, counts):
    """Thử seed tới khi val và test đều có đủ ba lớp (nốt tròn khá hiếm)."""
    ids = [s["score_id"] for s in sources if s["kind"] == "generated"]
    real = [s["score_id"] for s in sources if s["kind"] != "generated"]
    for attempt in range(500):
        rng = random.Random(SEED + attempt)
        shuf = ids[:]; rng.shuffle(shuf)
        val, test, train = shuf[:N_VAL], real + shuf[N_VAL:N_VAL + N_TEST_GEN], shuf[N_VAL + N_TEST_GEN:]
        ok = all(sum(counts[s]["whole_head"] for s in grp) >= 3 and sum(counts[s]["hollow_head"] for s in grp) >= 5
                 for grp in (val, test, train))
        if ok:
            return {"seed": SEED + attempt, "train": sorted(train), "val": sorted(val), "test": sorted(test)}
    raise SystemExit("Không chia được split có đủ ba lớp ở cả ba tập.")


# ---------- nhiễu ảnh ----------
def degrade(img, doc, rng, level, over=None):
    """level 'aug' (train/val) hoặc 'hard' (test): xoay nhẹ, đổi tỉ lệ, mờ, nhiễu hạt, JPEG.
    Trả về ảnh mới và danh sách nốt đã biến đổi toạ độ."""
    w, h = img.size
    ang = rng.uniform(-1.4, 1.4) if level == "aug" else rng.choice([-1, 1]) * rng.uniform(0.6, 1.2)
    sc = rng.uniform(0.8, 1.25) if level == "aug" else rng.uniform(0.85, 1.0)
    blur = rng.uniform(0, 1.2) if level == "aug" else rng.uniform(0.6, 1.1)
    noise = rng.uniform(0, 8) if level == "aug" else rng.uniform(6, 12)
    q = rng.randint(55, 90) if level == "aug" else rng.randint(40, 60)
    contrast = rng.uniform(0.8, 1.05)
    gray = rng.uniform(0, 25)
    if over:   # ghi đè tham số (dùng cho vision/stress.py)
        ang, sc, blur, noise, q = (over.get(k, v) for k, v in zip(("ang", "sc", "blur", "noise", "q"), (ang, sc, blur, noise, q)))

    out = img.rotate(ang, resample=Image.BICUBIC, center=(w / 2, h / 2), fillcolor=(255, 255, 255))
    nw, nh = max(64, round(w * sc)), max(64, round(h * sc))
    out = out.resize((nw, nh), Image.LANCZOS)
    if blur > 0.05:
        out = out.filter(ImageFilter.GaussianBlur(blur))
    arr = np.asarray(out).astype(np.float32)
    arr = 255 - (255 - arr) * contrast - gray * 0.4
    arr += np.random.default_rng(rng.randint(0, 2**31)).normal(0, noise, arr.shape[:2])[..., None]
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    buf = io.BytesIO(); out.save(buf, "JPEG", quality=q); buf.seek(0)
    out = Image.open(buf).convert("RGB")

    th = math.radians(ang)
    ca, sa = math.cos(th), math.sin(th)

    def tf(x, y):
        dx, dy = x - w / 2, y - h / 2
        # PIL.rotate quay NGƯỢC chiều kim đồng hồ khi nhìn ảnh (trục y hướng xuống)
        rx, ry = dx * ca + dy * sa, -dx * sa + dy * ca
        return (w / 2 + rx) * sc, (h / 2 + ry) * sc

    notes = []
    for n in doc["notes"]:
        cx, cy = tf(n["cx"], n["cy"])
        notes.append({**n, "cx": cx, "cy": cy, "w": n["w"] * sc, "h": n["h"] * sc})
    systems = []
    for s in doc["systems"]:
        mid_x = (s["x0"] + s["x1"]) / 2
        ys = [tf(mid_x, y)[1] for y in s["staff_y"]]
        x0, _ = tf(s["x0"], s["staff_y"][2]); x1, _ = tf(s["x1"], s["staff_y"][2])
        systems.append({**s, "staff_y": ys, "x0": x0, "x1": x1, "bars": [tf(b, s["staff_y"][2])[0] for b in s["bars"]]})
    return out, {**doc, "width": nw, "height": nh, "notes": notes, "systems": systems, "rotation_deg": ang, "scale": sc, "jpeg_q": q}


# ---------- cắt crop theo hệ ----------
def crops_from_page(img, doc):
    out = []
    W, H = img.size
    for s in doc["systems"]:
        ys = s["staff_y"]
        ss = (ys[4] - ys[0]) / 4
        y0, y1 = max(0, int(ys[0] - MARGIN_SS * ss)), min(H, int(ys[4] + MARGIN_SS * ss))
        notes = [n for n in doc["notes"] if n["system"] == s["index"]]
        crop = img.crop((0, y0, W, y1))
        lab = []
        for n in notes:
            cx, cy = n["cx"], n["cy"] - y0
            if not (0 <= cy < y1 - y0 and 0 <= cx < W):
                continue
            lab.append(f"{CLASSES.index(n['cls'])} {cx / W:.6f} {cy / (y1 - y0):.6f} {n['w'] / W:.6f} {n['h'] / (y1 - y0):.6f}")
        out.append((crop, lab, s["index"], len(lab)))
    return out


def main():
    sources = json.loads((OMR / "sources.json").read_text(encoding="utf-8"))
    docs = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted(PAGES.glob("*.json"))}
    counts = {s["score_id"]: Counter() for s in sources}
    for d in docs.values():
        for n in d["notes"]:
            counts[d["score_id"]][n["cls"]] += 1
    split = assign_splits(sources, counts)
    (OMR / "split.json").write_text(json.dumps(split, ensure_ascii=False, indent=2), encoding="utf-8")
    which = {sid: sp for sp in ("train", "val", "test") for sid in split[sp]}
    meta = {s["score_id"]: s for s in sources}

    for sp in ("train", "val", "test"):
        for k in ("images", "labels"):
            d = DS / k / sp
            d.mkdir(parents=True, exist_ok=True)
            for f in d.glob("*"): f.unlink()
    pages_dir = EVAL / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    for f in pages_dir.glob("*"): f.unlink()

    rng = random.Random(SEED)
    rows, eval_pages = [], []
    # biến thể theo split: train = sạch + 3 aug; val = sạch + 1 aug; test = sạch + 1 hard
    plan = {"train": [("clean", None)] + [(f"aug{i}", "aug") for i in range(3)],
            "val": [("clean", None), ("aug0", "aug")], "test": [("clean", None), ("hard0", "hard")]}
    for stem, doc in docs.items():
        sp = which[doc["score_id"]]
        src_img = Image.open(PAGES / f"{stem}.png").convert("RGB")
        for tag, level in plan[sp]:
            img, d = (src_img, doc) if level is None else degrade(src_img, doc, rng, level)
            image_id = f"{stem}__{tag}"
            for crop, lab, si, nn in crops_from_page(img, d):
                cid = f"{image_id}__s{si}"
                crop.save(DS / "images" / sp / f"{cid}.jpg", quality=95)
                (DS / "labels" / sp / f"{cid}.txt").write_text("\n".join(lab) + "\n", encoding="utf-8")
                rows.append({"image_id": cid, "score_id": doc["score_id"], "page": 1, "system": si, "variant": tag,
                             "source": meta[doc["score_id"]]["origin"], "license": meta[doc["score_id"]]["license"],
                             "image_path": f"data/omr/dataset/images/{sp}/{cid}.jpg", "label_path": f"data/omr/dataset/labels/{sp}/{cid}.txt",
                             "split": sp, "notes": nn, "font": doc["font"], "reviewed": "auto+overlay"})
            if sp in ("val", "test"):   # trang đầy đủ để đo luồng hoàn chỉnh (val chọn ngưỡng, test báo cáo)
                img.save(pages_dir / f"{image_id}.jpg", quality=95)
                eval_pages.append({"split": sp, "image_id": image_id, "score_id": doc["score_id"], "variant": tag, "path": f"data/omr/eval/pages/{image_id}.jpg",
                                   "systems": d["systems"], "notes": d["notes"], "width": d["width"], "height": d["height"]})
    (EVAL / "pages.json").write_text(json.dumps(eval_pages, ensure_ascii=False, indent=1), encoding="utf-8")

    with open(OMR / "manifest.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)
    (DS / "data.yaml").write_text(
        "# Dataset YOLO: crop theo hệ khuông. Đường dẫn tương đối theo thư mục này.\n"
        f"path: {DS.as_posix()}\ntrain: images/train\nval: images/val\ntest: images/test\nnames:\n"
        + "".join(f"  {i}: {c}\n" for i, c in enumerate(CLASSES)), encoding="utf-8")

    # thống kê
    stats = {}
    for sp in ("train", "val", "test"):
        c = Counter(); n_img = 0; srcs = set()
        for r in rows:
            if r["split"] != sp: continue
            n_img += 1; srcs.add(r["score_id"])
            for line in Path(ROOT / r["label_path"]).read_text().split("\n"):
                if line.strip(): c[CLASSES[int(line.split()[0])]] += 1
        base = [r for r in rows if r["split"] == sp and r["variant"] == "clean"]
        stats[sp] = {"sources": len(srcs), "crops": n_img, "clean_crops": len(base), "boxes": dict(c), "boxes_total": sum(c.values())}
    (OMR / "stats.json").write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"split": split, "stats": stats}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
