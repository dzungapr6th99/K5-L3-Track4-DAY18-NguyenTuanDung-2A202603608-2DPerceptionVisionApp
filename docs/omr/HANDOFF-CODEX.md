# Bàn giao cho Codex: đọc bản nhạc từ ảnh

Claude đã xong phần app, dữ liệu, train và đo. `REPORT.md` **chưa được sửa**, việc của Codex. Số liệu và lý do chi tiết: [README.md](README.md) cùng thư mục.

## Việc Codex cần làm

1. Điền `REPORT.md` (tên app ở dòng tiêu đề, 8 mục, mỗi mục ≥ 10 từ) từ bảng "Nguồn cho từng mục" bên dưới. `python verify.py` hiện báo 9 lỗi chỉ vì `REPORT.md` còn là mẫu. Trên Windows chạy `$env:PYTHONIOENCODING="utf-8"; python verify.py` để thấy lỗi (script in tiếng Việt bằng cp1252 sẽ ném `UnicodeEncodeError`).
2. Dòng metric mục 4 theo đúng mẫu của `verify.py`: `Kết quả test: F1 = 1.0000` (kèm mAP50 = 1.0000 và số liệu lần 1 nêu ở "Điểm phải ghi trung thực").
3. Khai báo demo ở mục App: `Demo: docs/demo/omr-1-doc-anh-ra-nhap.jpg` và `docs/demo/omr-2-tap-va-goi-y.jpg`.
4. Rà giấy phép: phông Verovio (Leipzig, Bravura, Gootville), Verovio, Ultralytics (AGPL-3.0, dùng làm thư viện train/suy luận), tệp `furusato.musicxml` (MIT, Antigravity). Quyết định có đưa `data/omr/` (30 MB) và ảnh mẫu `app/samples/omr/` lên repo công khai hay không.
5. Rà nhãn test bằng mắt nếu rubric đòi người rà: ảnh ghép ở `docs/omr/overlays/test-*.jpg`, manifest `data/omr/manifest.csv`.
6. Kiểm kích thước nộp (`models/final.pt` 5,3 MB) theo [SUBMISSION](../../SUBMISSION.md). `.gitignore` đã loại `runs/` và `/yolo11n.pt`; `logs/` (chỉ có `pip-torch.log`, `server.log`) nên bỏ hoặc không commit.

## Nguồn cho từng mục `REPORT.md`

| Mục | Lấy ở đâu |
| --- | --- |
| 1 Ý tưởng | README.md đầu trang (luồng, phạm vi). Con số chứng minh: F1 luồng hoàn chỉnh ≥ 0,85 trên test. |
| 2 Dữ liệu | README.md §1 (data card), `data/omr/manifest.csv`, `data/omr/split.json`, `data/omr/stats.json`, `data/omr/qa.json`. |
| 3 Model và train | README.md §2; log: `docs/omr/train/` (`results.csv`, `train-final.log`, `args.yaml`, `run-info.json`, `requirements.txt`). |
| 4 Đo trung thực | `docs/omr/test-metrics.json` (lần 2), `docs/omr/test-metrics-run1-before-staff-fix.json` (lần 1), `docs/omr/val-metrics.json`; ba ảnh lỗi trong `docs/omr/errors/`; phân tích ở README.md §3. |
| 5 App | `app/js/omr.js`, `app/js/omrscore.js`, `vision/omr.py`, `vision/server.py`; demo trong `docs/demo/`. |
| 6 Thử nghiệm thêm | Phép thử tải nặng `docs/omr/stress-metrics.json` (tuỳ chọn). |
| 7 Hạn chế | README.md §4. |
| 8 Cách chạy lại | README.md §5 (lệnh PowerShell từ gốc repo). Weights: `models/final.pt`, cấu hình `models/final.json`. |

## Điểm phải ghi trung thực trong báo cáo

- **Ảnh là bản in tổng hợp** (Verovio, ba phông), không phải ảnh chụp thật. 17/18 bài gốc là giai điệu sinh tự động (CC0); bài thật duy nhất là trích từ Furusato. Chưa kiểm trên ảnh chụp hoặc scan.
- **Test nhỏ và đếm đôi:** 4 bài, 24 trang, 276 hộp = 138 nốt thật × (bản sạch + bản nhiễu). Val 3 bài, cũng bão hoà (F1 = 1,0 ở mọi `conf`/`tol`), nên `conf` 0,25 và `tol` 0,8 là mặc định, không phải kết quả chọn.
- **Hai lần đo test:** lần 1 F1 = 0,9909 (271/0/5; đúng số ô nhịp 0,908), lần 2 F1 = 1,0000 (276/0/0). Giữa hai lần chỉ sửa hậu xử lý (tách khuông ngắn, loại cán nốt khỏi vạch ô nhịp) sau khi thấy lỗi trên test, nên test không còn hoàn toàn sạch. Weights và ngưỡng không đổi.
- **Giới hạn thật:** mờ nặng F1 ≈ 0,54; ảnh nhỏ + mờ + nghiêng + nhiễu cùng lúc F1 = 0 (không tách được khuông).
- **Nhãn:** đối chiếu tự động với MusicXML cho mọi nốt; chưa có người rà tay toàn bộ nhãn test.
- **Train:** lượt batch 4 ở 960px tràn VRAM (log `train-final-oom-batch4.log`), lượt chính thức dùng batch 2.
- Không có baseline Audiveris.

## Cách kiểm nhanh

```powershell
$LabPython = Join-Path $env:TEMP "ai20k-day18\Scripts\python.exe"
node --test "tests/piano/*.test.mjs"
& $LabPython -m unittest discover -s tests
& $LabPython vision/evaluate.py --weights models/final.pt --split test --conf 0.25 --tol 0.8 --imgsz 960 --out docs/omr/test-metrics-recheck.json
& $LabPython vision/server.py --port 8000
```

Kỳ vọng: 22 test JS và 12 test Python đạt; đo lại cho F1 = 1,0000. Nếu máy chưa có venv, tạo theo README.md §5 (torch cu118 nặng khoảng 2,8 GB). Trong app mở `http://localhost:8000`, mục "Đọc bản nhạc từ ảnh", tải `app/samples/omr/furusato-bars-hard.jpg`, bấm "Xác nhận và dùng bản này", rồi thử Phát, Gợi ý.
