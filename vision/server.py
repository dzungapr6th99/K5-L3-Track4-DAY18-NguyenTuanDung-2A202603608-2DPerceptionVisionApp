"""Máy chủ local: phục vụ web app (thư mục app/) và API đọc ảnh bản nhạc.

    python vision/server.py                     # http://localhost:8000
    python vision/server.py --port 8010 --weights models/final.pt

API:
    GET  /api/omr/status           -> {"available": bool, "weights": ..., "conf": ..., "error": ...}
    POST /api/omr/read             (body = byte ảnh PNG/JPG, Content-Type: image/png|image/jpeg) -> bản nháp nốt
Chỉ lắng nghe 127.0.0.1. Ảnh chỉ được xử lý trong bộ nhớ, không ghi ra đĩa.
"""
from __future__ import annotations

import argparse
import json
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
MAX_BYTES = 15 * 1024 * 1024
ALLOWED = {"image/png", "image/jpeg", "image/jpg"}


class Engine:
    def __init__(self, weights: Path, conf: float, imgsz: int):
        self.weights, self.conf, self.imgsz = weights, conf, imgsz
        self.model, self.error, self.lock = None, None, threading.Lock()
        self.load()

    def load(self):
        if not self.weights.exists():
            self.error = f"Chưa có weights ({self.weights.relative_to(ROOT) if self.weights.is_relative_to(ROOT) else self.weights}). Hãy train hoặc đặt models/final.pt."
            return
        try:
            from ultralytics import YOLO
            self.model = YOLO(str(self.weights))
            self.error = None
        except Exception as e:  # noqa: BLE001
            self.error = f"Không nạp được weights: {e}"

    def read(self, data: bytes):
        import omr
        if self.model is None:
            raise omr.OmrError(self.error or "Model chưa sẵn sàng.")
        import torch
        with self.lock:
            return omr.read_score(data, self.model, conf=self.conf, imgsz=self.imgsz, device=0 if torch.cuda.is_available() else "cpu")


class Handler(SimpleHTTPRequestHandler):
    engine: Engine = None  # gán trong main

    def log_message(self, fmt, *args):   # gọn log
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/omr/status":
            e = self.engine
            return self._json(200, {"available": e.model is not None, "weights": e.weights.name, "conf": e.conf, "error": e.error})
        return super().do_GET()

    def do_POST(self):
        import omr
        if self.path.split("?")[0] != "/api/omr/read":
            return self._json(404, {"error": "Không có API này."})
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ctype not in ALLOWED:
            return self._json(415, {"error": "Chỉ nhận ảnh PNG hoặc JPG."})
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = 0
        if n <= 0:
            return self._json(400, {"error": "Tệp ảnh rỗng."})
        if n > MAX_BYTES:
            return self._json(413, {"error": f"Ảnh quá lớn (tối đa {MAX_BYTES // 1024 // 1024} MB)."})
        data = self.rfile.read(n)
        try:
            d = self.engine.read(data)
        except omr.OmrError as e:
            return self._json(422, {"error": str(e)})
        except Exception as e:  # noqa: BLE001
            return self._json(500, {"error": f"Lỗi khi đọc ảnh: {e}"})
        import base64
        import cv2
        ok, buf = cv2.imencode(".jpg", d.gray, [cv2.IMWRITE_JPEG_QUALITY, 88])
        return self._json(200, {
            "image": "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii"),
            "width": d.width, "height": d.height, "rotation_deg": d.rotation_deg, "warnings": d.warnings,
            "systems": d.systems, "notes": d.notes, "conf": self.engine.conf, "weights": self.engine.weights.name,
        })


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--weights", default=str(ROOT / "models" / "final.pt"))
    ap.add_argument("--conf", type=float, default=None, help="mặc định đọc từ models/final.json")
    ap.add_argument("--imgsz", type=int, default=None)
    a = ap.parse_args()
    cfg = {}
    cfg_path = ROOT / "models" / "final.json"
    if cfg_path.exists():
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    conf = a.conf if a.conf is not None else cfg.get("conf", 0.25)
    imgsz = a.imgsz if a.imgsz is not None else cfg.get("imgsz", 960)
    Handler.engine = Engine(Path(a.weights), conf, imgsz)
    handler = partial(Handler, directory=str(ROOT / "app"))
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), handler)
    print(f"App: http://localhost:{a.port}  |  model: {'sẵn sàng' if Handler.engine.model else Handler.engine.error}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
