"""Đo detector và luồng hoàn chỉnh (trang ảnh -> bản nháp nốt) TRƯỚC khi người dùng sửa.

    python vision/evaluate.py --weights runs/final/weights/best.pt --split val  --out docs/omr/val-metrics.json
    python vision/evaluate.py --weights models/final.pt            --split test --conf 0.25 --out docs/omr/test-metrics.json

Quy ước đo luồng hoàn chỉnh:
  * Ghép một-một theo vị trí: trong cùng một hệ khuông, ghép nốt dự đoán với nốt đáp án gần nhất theo trục x
    (|dx| <= tol * khoảng cách dòng kẻ). tol được chọn trên val và khoá trước khi chạy test.
  * Cặp ghép đúng khi khớp CẢ cao độ lẫn trường độ. Cặp sai cao độ/trường độ tính cả FP và FN.
    Nốt mất = FN, nốt thừa = FP. F1 = 2TP / (2TP + FP + FN).
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import omr  # noqa: E402


def match(preds, gts, ss, tol):
    """Ghép một-một tham lam theo |dx| nhỏ nhất trong cùng hệ. Trả danh sách (pred|None, gt|None)."""
    pairs = sorted(((abs(p["cx"] - g["cx"]), i, j) for i, p in enumerate(preds) for j, g in enumerate(gts)
                    if p["system"] == g["system"] and abs(p["cx"] - g["cx"]) <= tol * ss))
    up, ug, out = set(), set(), []
    for _, i, j in pairs:
        if i in up or j in ug:
            continue
        up.add(i); ug.add(j); out.append((preds[i], gts[j]))
    out += [(p, None) for i, p in enumerate(preds) if i not in up]
    out += [(None, g) for j, g in enumerate(gts) if j not in ug]
    return out


def score_pages(pages, model, conf, tol, imgsz, device=None, detail=False):
    tp = fp = fn = 0
    errors, meas_ok, meas_n = [], 0, 0
    kinds = Counter()
    per_page = []
    for pg in pages:
        data = (ROOT / pg["path"]).read_bytes()
        try:
            draft = omr.read_score(data, model, conf=conf, imgsz=imgsz, device=device)
            preds = [n for n in draft.notes if n["included"]]
        except omr.OmrError as e:
            preds, draft = [], None
            kinds["pipeline_error"] += 1
        ss = (pg["systems"][0]["staff_y"][4] - pg["systems"][0]["staff_y"][0]) / 4
        ptp = pfp = pfn = 0
        for p, g in match(preds, pg["notes"], ss, tol):
            if p is not None and g is not None:
                if (p["step"], p["octave"]) == (g["step"], g["octave"]) and p["dur"] == g["dur"]:
                    tp += 1; ptp += 1
                else:
                    fp += 1; fn += 1; pfp += 1; pfn += 1
                    why = ("pitch" if (p["step"], p["octave"]) != (g["step"], g["octave"]) else "") + \
                          ("+duration" if p["dur"] != g["dur"] and (p["step"], p["octave"]) != (g["step"], g["octave"]) else
                           "duration" if p["dur"] != g["dur"] else "")
                    kinds[why] += 1
                    errors.append({"image_id": pg["image_id"], "type": why, "pred": f'{p["step"]}{p["octave"]}/{p["dur"]}',
                                   "gt": f'{g["step"]}{g["octave"]}/{g["dur"]}', "system": g["system"], "cx": round(g["cx"]), "cy": round(g["cy"]),
                                   "pred_cls": p["cls"], "gt_cls": g["cls"], "conf": p["conf"]})
                meas_n += 1; meas_ok += int(p["measure"] == g["measure"])
            elif p is not None:
                fp += 1; pfp += 1; kinds["extra"] += 1
                errors.append({"image_id": pg["image_id"], "type": "extra", "pred": f'{p["step"]}{p["octave"]}/{p["dur"]}', "gt": None,
                               "system": p["system"], "cx": round(p["cx"]), "cy": round(p["cy"]), "pred_cls": p["cls"], "conf": p["conf"]})
            else:
                fn += 1; pfn += 1; kinds["missed"] += 1
                errors.append({"image_id": pg["image_id"], "type": "missed", "pred": None, "gt": f'{g["step"]}{g["octave"]}/{g["dur"]}',
                               "system": g["system"], "cx": round(g["cx"]), "cy": round(g["cy"]), "gt_cls": g["cls"]})
        per_page.append({"image_id": pg["image_id"], "variant": pg["variant"], "gt": len(pg["notes"]), "tp": ptp, "fp": pfp, "fn": pfn})
    f1 = 2 * tp / (2 * tp + fp + fn) if tp + fp + fn else 0.0
    res = {"tp": tp, "fp": fp, "fn": fn, "precision": tp / (tp + fp) if tp + fp else 0.0, "recall": tp / (tp + fn) if tp + fn else 0.0,
           "f1": f1, "measure_accuracy_on_matched": meas_ok / meas_n if meas_n else 0.0, "error_kinds": dict(kinds),
           "pages": len(pages), "gt_notes": sum(len(p["notes"]) for p in pages), "sources": len({p["score_id"] for p in pages})}
    if detail:
        res["per_page"] = per_page; res["errors"] = errors
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--weights", required=True)
    ap.add_argument("--split", choices=["val", "test"], required=True)
    ap.add_argument("--conf", type=float, default=0.25)
    ap.add_argument("--tol", type=float, default=0.8)
    ap.add_argument("--imgsz", type=int, default=960)
    ap.add_argument("--out", required=True)
    ap.add_argument("--tune", action="store_true", help="quét conf và tol trên val rồi in bảng (chỉ dùng với --split val)")
    a = ap.parse_args()

    import torch
    from ultralytics import YOLO
    device = 0 if torch.cuda.is_available() else "cpu"
    model = YOLO(a.weights)
    pages = [p for p in json.loads((ROOT / "data/omr/eval/pages.json").read_text(encoding="utf-8")) if p["split"] == a.split]

    out = {"weights": a.weights, "split": a.split, "conf": a.conf, "tol": a.tol, "imgsz": a.imgsz}
    if a.tune:
        assert a.split == "val", "chỉ được chọn ngưỡng trên val"
        grid = []
        for conf in (0.15, 0.25, 0.35, 0.5):
            for tol in (0.5, 0.8, 1.2):
                r = score_pages(pages, model, conf, tol, a.imgsz, device)
                grid.append({"conf": conf, "tol": tol, "f1": round(r["f1"], 4), "precision": round(r["precision"], 4), "recall": round(r["recall"], 4)})
                print(grid[-1])
        out["grid"] = grid
    out["detector"] = None
    ds = ROOT / "data/omr/dataset/data.yaml"
    m = model.val(data=str(ds), split=a.split, imgsz=a.imgsz, conf=0.001, iou=0.6, device=device, verbose=False, plots=False)
    out["detector"] = {"mAP50": float(m.box.map50), "mAP50-95": float(m.box.map), "precision": float(m.box.mp), "recall": float(m.box.mr),
                       "per_class_AP50": {n: float(v) for n, v in zip([model.names[i] for i in sorted(model.names)], m.box.ap50)},
                       "images": int(len(list((ROOT / f"data/omr/dataset/images/{a.split}").glob("*.jpg"))))}
    out["pipeline"] = score_pages(pages, model, a.conf, a.tol, a.imgsz, device, detail=True)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    p = out["pipeline"]
    print(f"[{a.split}] mAP50={out['detector']['mAP50']:.4f}  F1={p['f1']:.4f} (TP={p['tp']} FP={p['fp']} FN={p['fn']}) "
          f"trang={p['pages']} nốt={p['gt_notes']} nguồn={p['sources']}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
