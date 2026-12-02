"""Fine-tune YOLO11n (pretrained) trên crop khuông.

    python vision/train.py --name smoke  --epochs 3  --imgsz 640           # lượt ngắn kiểm đường dẫn/nhãn/GPU
    python vision/train.py --name final  --epochs 80 --imgsz 960 --seed 0  # lượt chính thức

Bỏ lật ảnh (fliplr=0, flipud=0) vì lật làm sai bố cục bản nhạc. Cấu hình, seed và phiên bản thư viện được ghi vào runs/<name>/run-info.json.
"""
from __future__ import annotations

import argparse
import json
import platform
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True)
    ap.add_argument("--epochs", type=int, default=80)
    ap.add_argument("--imgsz", type=int, default=960)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--device", default=None)
    ap.add_argument("--weights", default=str(ROOT / "yolo11n.pt"))
    a = ap.parse_args()

    import torch
    import ultralytics
    from ultralytics import YOLO

    device = a.device if a.device is not None else (0 if torch.cuda.is_available() else "cpu")
    cfg = dict(
        data=str(ROOT / "data" / "omr" / "dataset" / "data.yaml"), epochs=a.epochs, imgsz=a.imgsz, batch=a.batch,
        seed=a.seed, deterministic=True, device=device, project=str(ROOT / "runs"), name=a.name, exist_ok=True,
        fliplr=0.0, flipud=0.0, mosaic=0.0, degrees=0.0, hsv_h=0.0, hsv_s=0.0, scale=0.15, translate=0.05,
        patience=30, workers=2, plots=True, cache=False,
    )
    model = YOLO(a.weights)   # tự tải yolo11n.pt pretrained nếu chưa có
    model.train(**cfg)
    out = ROOT / "runs" / a.name
    (out / "run-info.json").write_text(json.dumps({
        "config": {k: (str(v) if isinstance(v, Path) else v) for k, v in cfg.items()}, "pretrained": "yolo11n.pt",
        "ultralytics": ultralytics.__version__, "torch": torch.__version__, "cuda": torch.cuda.is_available(),
        "gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else None, "python": platform.python_version(),
    }, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Xong:", out)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
