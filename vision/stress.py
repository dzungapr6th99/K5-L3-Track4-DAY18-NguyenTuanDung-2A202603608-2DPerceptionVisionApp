"""Phép thử tải nặng (THÔNG TIN, không phải số test chính thức): làm xấu ảnh test hơn mức huấn luyện rồi đo lại luồng hoàn chỉnh.

    python vision/stress.py --out docs/omr/stress-metrics.json
"""
import argparse, io, json, random, sys
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_dataset as bd, evaluate, omr  # noqa: E402

ROOT = bd.ROOT
CASES = {
    "nghieng_2.5deg": {"ang": 2.5, "sc": 1.0, "blur": 0.3, "noise": 4, "q": 85},
    "nho_0.5x": {"ang": 0.0, "sc": 0.5, "blur": 0.3, "noise": 4, "q": 85},
    "mo_blur2": {"ang": 0.0, "sc": 1.0, "blur": 2.0, "noise": 4, "q": 85},
    "jpeg_q15_nhieu": {"ang": 0.0, "sc": 1.0, "blur": 0.3, "noise": 18, "q": 15},
    "tat_ca_cung_luc": {"ang": 2.0, "sc": 0.6, "blur": 1.5, "noise": 14, "q": 25},
}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); a = ap.parse_args()
    import torch
    from ultralytics import YOLO
    cfg = json.loads((ROOT / "models/final.json").read_text(encoding="utf-8"))
    model = YOLO(str(ROOT / cfg["weights"])); dev = 0 if torch.cuda.is_available() else "cpu"
    pages = [p for p in json.loads((ROOT / "data/omr/eval/pages.json").read_text(encoding="utf-8")) if p["split"] == "test" and p["variant"] == "clean"]
    clean = {p["image_id"]: Image.open(ROOT / p["path"]).convert("RGB") for p in pages}
    # trang sạch gốc (chưa nén) để làm xấu từ đầu
    src = {}
    for p in pages:
        stem = p["image_id"].rsplit("__", 1)[0]
        src[p["image_id"]] = (Image.open(ROOT / "data/omr/pages" / f"{stem}.png").convert("RGB"),
                              json.loads((ROOT / "data/omr/pages" / f"{stem}.json").read_text(encoding="utf-8")))
    tmp = ROOT / "data/omr/eval/stress_tmp"; tmp.mkdir(exist_ok=True)
    out = {}
    for name, over in CASES.items():
        eps = []
        for iid, (img, doc) in src.items():
            im, d = bd.degrade(img, doc, random.Random(7), "aug", over)
            f = tmp / f"{iid}__{name}.jpg"; im.save(f, quality=over["q"])
            eps.append({"image_id": f"{iid}__{name}", "score_id": doc["score_id"], "variant": name, "path": str(f.relative_to(ROOT)).replace("\\", "/"),
                        "systems": d["systems"], "notes": d["notes"]})
        r = evaluate.score_pages(eps, model, cfg["conf"], cfg["match_tol_ss"], cfg["imgsz"], dev)
        out[name] = {k: r[k] for k in ("tp", "fp", "fn", "precision", "recall", "f1", "measure_accuracy_on_matched", "error_kinds", "pages", "gt_notes")}
        print(name, {k: (round(v, 3) if isinstance(v, float) else v) for k, v in out[name].items()})
    Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); main()
