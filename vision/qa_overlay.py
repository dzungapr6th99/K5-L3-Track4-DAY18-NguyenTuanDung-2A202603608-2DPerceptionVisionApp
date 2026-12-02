"""Vẽ hộp nhãn lên crop và kiểm tự động nhãn (rà nhãn).

    python vision/qa_overlay.py            # -> docs/omr/overlays/<split>-NN.jpg + data/omr/qa.json

Kiểm tự động trên MỌI crop của mọi split:
  * hộp nằm trong ảnh;
  * với đầu đặc (filled_head) và đầu tròn/trắng: vùng hộp có đủ pixel tối (đầu nốt thật nằm ở đó);
(Cao độ và trường độ đã được đối chiếu với MusicXML gốc ngay lúc dàn trang trong vision/render.py.)
Rồi xuất ảnh ghép có hộp để người rà nhìn bằng mắt.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
DS = ROOT / "data" / "omr" / "dataset"
CLASSES = ["filled_head", "hollow_head", "whole_head"]
COL = {"filled_head": (0, 160, 60), "hollow_head": (30, 90, 220), "whole_head": (220, 120, 0)}


def main():
    out_dir = ROOT / "docs" / "omr" / "overlays"
    out_dir.mkdir(parents=True, exist_ok=True)
    report = {}
    for sp in ("train", "val", "test"):
        imgs = sorted((DS / "images" / sp).glob("*.jpg"))
        bad, total, sheet = [], 0, []
        for p in imgs:
            im = Image.open(p).convert("RGB")
            W, H = im.size
            g = np.asarray(im.convert("L"))
            lab = [l.split() for l in (DS / "labels" / sp / f"{p.stem}.txt").read_text().splitlines() if l.strip()]
            d = ImageDraw.Draw(im)
            for c, cx, cy, w, h in lab:
                cx, cy, w, h = float(cx) * W, float(cy) * H, float(w) * W, float(h) * H
                total += 1
                x0, x1, y0, y1 = int(cx - w / 2), int(cx + w / 2), int(cy - h / 2), int(cy + h / 2)
                if x0 < 0 or y0 < 0 or x1 > W or y1 > H:
                    bad.append((p.name, "ngoài ảnh")); continue
                dark = float((g[y0:y1, x0:x1] < 128).mean())
                kind = CLASSES[int(c)]
                if kind == "filled_head" and dark < 0.45:
                    bad.append((p.name, f"đầu đặc chỉ {dark:.2f} tối"))
                if kind != "filled_head" and dark < 0.12:
                    bad.append((p.name, f"đầu rỗng chỉ {dark:.2f} tối"))
                d.rectangle([x0 - 1, y0 - 1, x1 + 1, y1 + 1], outline=COL[kind], width=2)
            sheet.append(im)
        report[sp] = {"crops": len(imgs), "boxes": total, "failed_checks": len(bad), "examples": bad[:10]}
        # ảnh ghép: tối đa 12 crop đầu tiên mỗi split, chia nhóm 6
        for k in range(0, min(len(sheet), 12), 6):
            grp = sheet[k:k + 6]
            w = max(i.width for i in grp); h = sum(min(i.height, 260) + 4 for i in grp)
            canvas = Image.new("RGB", (w, h), "white"); y = 0
            for i in grp:
                canvas.paste(i, (0, y)); y += min(i.height, 260) + 4
            canvas.save(out_dir / f"{sp}-{k // 6 + 1:02d}.jpg", quality=88)
    (ROOT / "data" / "omr" / "qa.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
