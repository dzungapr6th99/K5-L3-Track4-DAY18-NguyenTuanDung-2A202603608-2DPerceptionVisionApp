"""Tải bài mẫu Ode to Joy (Easy variation) từ MuseTrainer vào app/samples/musetrainer/.

    python scripts/fetch_musetrainer_sample.py

Tệp tải về KHÔNG được commit (đã nằm trong .gitignore) vì quyền của bản phối cụ thể
chưa được xác minh. Xem app/README.md.
"""
import sys
sys.stdout.reconfigure(encoding="utf-8")
import urllib.request
from pathlib import Path

URL = "https://musetrainer.github.io/library/scores/Ode_to_Joy_Easy_variation.mxl"
DEST = Path(__file__).resolve().parent.parent / "app" / "samples" / "musetrainer" / "Ode_to_Joy_Easy_variation.mxl"

DEST.parent.mkdir(parents=True, exist_ok=True)
with urllib.request.urlopen(URL, timeout=30) as r:
    data = r.read()
if data[:2] != b"PK":
    sys.exit("Tệp tải về không phải .mxl (zip) hợp lệ, dừng lại.")
DEST.write_bytes(data)
print(f"Đã lưu {DEST} ({len(data)} byte)")
