"""Vẽ ảnh lỗi thật của lượt đo test thứ nhất (trước khi sửa hậu xử lý) vào docs/omr/errors/.
Đáp án gốc = hộp đỏ; chú thích nói rõ lỗi ở khâu nào (tách khuông, vạch ô nhịp), không phải detector."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parent.parent
pages = {p["image_id"]: p for p in json.loads((ROOT / "data/omr/eval/pages.json").read_text(encoding="utf-8"))}
run1 = json.loads((ROOT / "docs/omr/test-metrics-run1-before-staff-fix.json").read_text(encoding="utf-8"))["pipeline"]["errors"]

def fig(iid, title, boxes, bars=(), out=None):
    pg = pages[iid]; im = Image.open(ROOT / pg["path"]).convert("RGB"); d = ImageDraw.Draw(im)
    for (cx, cy, w, h) in boxes:
        d.rectangle([cx - w / 2 - 4, cy - h / 2 - 4, cx + w / 2 + 4, cy + h / 2 + 4], outline=(220, 0, 0), width=3)
    for x, y0, y1 in bars:
        d.line([x, y0, x, y1], fill=(220, 0, 220), width=3)
    pad = Image.new("RGB", (im.width, im.height + 34), "white"); pad.paste(im, (0, 34))
    ImageDraw.Draw(pad).text((6, 10), title, fill=(0, 0, 0))
    pad.save(ROOT / "docs/omr/errors" / out, quality=90)

for iid in ("ex-17__v2__clean", "furusato-bars__v0__hard0"):
    errs = [e for e in run1 if e["image_id"] == iid]
    pg = pages[iid]; box = [(e["cx"], e["cy"], pg["notes"][0]["w"], pg["notes"][0]["h"]) for e in errs]
    fig(iid, f"{iid}: dap an (hop do) bi MAT vi he khuong cuoi ngan khong duoc tach (loi tach khuong, khong phai detector)", box, out=f"missed-{iid}.jpg")
pg = pages["ex-01__v1__hard0"]; s = pg["systems"][1]
fig("ex-01__v1__hard0", "ex-01__v1__hard0: duong tim = canh nhan nham la vach o nhip (can not F4); gay lech so o nhip tu he 2", [],
    bars=[(114, s["staff_y"][0], s["staff_y"][4])], out="measure-stem-as-barline.jpg")
print(sorted(p.name for p in (ROOT / "docs/omr/errors").glob("*")))
