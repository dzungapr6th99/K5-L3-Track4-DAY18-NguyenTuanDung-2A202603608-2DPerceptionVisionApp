# Đọc bản nhạc từ ảnh: dữ liệu, model, số đo, cách chạy

Luồng: **tải ảnh PNG/JPG → tách hệ khuông → YOLO11n tìm đầu nốt → cao độ từ hình học năm dòng kẻ → chia ô nhịp → người học rà → Phát / Tập từng nốt / Gợi ý.**
Phạm vi: ảnh in rõ, khoá Sol, giai điệu tay phải đơn âm, một khuông mỗi hệ, chỉ nốt đen, trắng, tròn, không dấu hoá/dấu lặng/dấu nối/cờ/gạch nối.

## 1. Dữ liệu (data card)

| Mục | Nội dung |
| --- | --- |
| Nguồn nhạc | **18 bài gốc**: 1 bài trích thật + 17 bài tập sinh bằng `vision/sources.py` (seed 20260412, CC0). Bài thật là `furusato-bars`: các ô nhịp 3, 9, 15 của `data/scores/furusato.musicxml` (Antigravity; giai điệu public domain, tệp MIT, xem `data/SOURCES.md`) thoả phạm vi. Hầu hết bản nhạc thật không thoả phạm vi (có móc đơn, nốt chấm, dấu lặng) nên phần lớn là giai điệu sinh. |
| Ảnh | Dàn trang bằng **Verovio 6.4.1** với ba phông (Leipzig, Bravura, Gootville), ba cỡ và ba bề rộng, chụp ra PNG bằng Edge headless: 18 bài × 3 biến thể = **54 trang** (`vision/render.py`). **Đây là ảnh in tổng hợp, không phải ảnh chụp/scan thật.** |
| Nhãn | Hộp quanh **đầu nốt**, ba lớp `filled_head`, `hollow_head`, `whole_head` (= 1, 2, 4 phách). Toạ độ lấy từ hình học SVG của Verovio. Cao độ và trường độ suy từ hình học rồi **đối chiếu từng nốt với MusicXML gốc**; lệch là script dừng (cả 54 trang qua). |
| Rà nhãn | Tự động trên **100% crop** (`vision/qa_overlay.py`, `data/omr/qa.json`): hộp trong ảnh, đầu đặc đủ pixel tối, đầu rỗng đủ pixel tối. 0 lỗi / 408 crop / 2 382 hộp. Xem bằng mắt các ảnh ghép `docs/omr/overlays/` (người viết chỉ mới xem `test-01.jpg`, 6 crop). **Chưa có người rà tay toàn bộ nhãn test**, cần người rà nếu rubric đòi hỏi. |
| Chia split | **Theo bài gốc trước, rồi mới tăng cường và cắt crop**: mọi trang, biến thể, crop của một bài ở chung split (`data/omr/split.json`). Train 11 bài, val 3 bài (`ex-02`, `ex-04`, `ex-08`), test 4 bài (`ex-01`, `ex-06`, `ex-17`, `furusato-bars`). Seed chia được thử tới khi val và test đều có đủ ba lớp. |
| Tăng cường | Chỉ làm sau khi chia: xoay ±1,4°, đổi tỉ lệ 0,8–1,25, mờ, nhiễu hạt, đổi tương phản, JPEG q55–90. Train = sạch + 3 bản nhiễu; val = sạch + 1; test = sạch + 1 bản “khó” (xoay 0,6–1,2°, tỉ lệ 0,85–1, mờ, nhiễu, JPEG q40–60). Không lật ảnh. |
| Crop | Theo hệ khuông, biên 6 khoảng cách dòng trên/dưới. |
| Manifest | `data/omr/manifest.csv`: `image_id, score_id, page, system, variant, source, license, image_path, label_path, split, notes, font, reviewed`. Thống kê: `data/omr/stats.json`. |

| Split | Bài gốc | Crop | Hộp (đen / trắng / tròn) |
| --- | ---: | ---: | --- |
| train | 11 | 312 (78 sạch + 234 nhiễu) | 1392 / 456 / 36 |
| val | 3 | 44 | 132 / 78 / 12 |
| test | 4 | 52 | 186 / 78 / 12 |

Lưu ý khi đọc số: mỗi trang val/test xuất hiện **hai lần** (sạch và bản nhiễu), nên 276 hộp test là **138 nốt thật** đếm hai lần. Số nguồn test chỉ là 4.

## 2. Model và train

- **YOLO11n Detect, khởi tạo từ `yolo11n.pt` pretrained**, fine-tune bằng `vision/train.py`. Ultralytics 8.4.225, torch 2.7.1+cu118, GTX 1650 4 GB (`docs/omr/train/requirements.txt`, `run-info.json`, `args.yaml`).
- Cấu hình chính thức: 40 epoch, `imgsz=960`, `batch=2`, `seed=0`, `deterministic=True`, `fliplr=flipud=mosaic=0`, `scale=0.15`. Weights chọn: `best.pt` → **`models/final.pt`** (5,3 MB), cấu hình suy luận `models/final.json`.
- Log: `docs/omr/train/` (`results.csv` 40 epoch, `train-final.log`, `results.png`, `confusion_matrix_normalized.png`). Lượt ngắn kiểm đường dẫn/GPU: `smoke-results.csv` (3 epoch, 640). Lượt `batch=4` ở 960 bị tràn VRAM, log giữ ở `train-final-oom-batch4.log`.
- Chọn cấu hình trên val: **val bão hoà** (mAP50 = 1,0, F1 = 1,0 ở mọi `conf ∈ {0,15; 0,25; 0,35; 0,5}` × `tol ∈ {0,5; 0,8; 1,2}`, xem `val-metrics.json`) nên lưới không phân biệt được; khoá giá trị mặc định `conf=0,25`, `tol=0,8`, `imgsz=960` **trước khi chạy test**.

## 3. Đo trên test

Quy ước luồng hoàn chỉnh (`vision/evaluate.py`): đưa **trang ảnh đầy đủ** qua đúng pipeline của app, trước khi người dùng sửa. Ghép một-một theo vị trí: cùng hệ, nốt gần nhất theo trục x, |dx| ≤ 0,8 khoảng cách dòng. Cặp đúng khi khớp cả cao độ lẫn trường độ; cặp sai tính FP và FN; nốt mất là FN, nốt thừa là FP. F1 = 2TP/(2TP+FP+FN).

| Lần đo (test: 4 bài, 24 trang, 276 nốt đếm cả bản sạch lẫn nhiễu) | mAP50 detector | TP / FP / FN | F1 | Đúng số ô nhịp (trên nốt ghép được) |
| --- | ---: | --- | ---: | ---: |
| **Lần 1**, trước khi sửa hậu xử lý (`test-metrics-run1-before-staff-fix.json`) | 1,000 | 271 / 0 / 5 | 0,9909 | 0,908 |
| **Lần 2**, sau khi sửa hậu xử lý (`test-metrics.json`) | 1,000 | 276 / 0 / 0 | **1,0000** | 1,000 |

Kết quả test: F1 = 1.0000 (luồng hoàn chỉnh, lần 2); mAP50 = 1.0000 (detector, mAP50-95 = 0,972). Đạt mục tiêu F1 ≥ 0,85 trong phạm vi MVP.

**Trung thực về lần 2:** hai lỗi ở lần 1 (bên dưới) tìm ra từ chính tập test, rồi mình sửa hậu xử lý (không đụng weights hay ngưỡng model) và đo lại. Vì thế test không còn “sạch” hoàn toàn. Số đáng tin hơn để báo là cả hai dòng trên kèm lý do, và val (F1 = 1,0 ở cả hai lần) không bị tác động.

### Phân tích lỗi thật (lần 1)

Cả năm nốt mất và 25 nốt sai số ô nhịp là lỗi **hậu xử lý hình học**, không phải lỗi detector (mAP50 = 1,0 ở mức crop):

1. **Mất 5 nốt (3 trang)**: hệ khuông cuối chỉ có 1–3 nốt, dòng kẻ ngắn nên bị bỏ qua vì ngưỡng độ dài dòng kẻ tính theo tỉ lệ với khuông dài nhất. Không có crop nào của hệ đó được đưa vào YOLO. Ảnh: `errors/missed-ex-17__v2__clean.jpg` (nốt tròn D4, hộp đỏ), `errors/missed-furusato-bars__v0__hard0.jpg` (ba nốt đen C5). Sửa: ngưỡng độ dài dòng kẻ tuyệt đối (`omr.find_staves`).
2. **Sai số ô nhịp (25 nốt, trang `ex-01__v1__hard0`)**: cán của nốt thấp (F4, G4) dài đủ bốn khoảng cách dòng nên bị coi là vạch ô nhịp, làm lệch số ô nhịp từ hệ thứ hai trở đi. Ảnh: `errors/measure-stem-as-barline.jpg` (đường tím). Sửa: bỏ các cột nằm sát mép đầu nốt đã nhận diện (`omr.find_barlines`).

### Phép thử tải nặng (thông tin, không phải số test)

Làm xấu ảnh test hơn mức huấn luyện, 12 trang sạch, 138 nốt (`docs/omr/stress-metrics.json`, `vision/stress.py`):

| Điều kiện | F1 | Ghi chú |
| --- | ---: | --- |
| nghiêng 2,5° | 1,000 | |
| thu nhỏ 0,5× | 0,955 | mất 12 nốt, 1 trang lỗi pipeline |
| JPEG q15 + nhiễu mạnh | 0,951 | |
| mờ Gaussian σ = 2 | **0,538** | 7 trang pipeline báo lỗi (không tách được khuông hoặc không thấy nốt) |
| nghiêng 2° + 0,6× + mờ + nhiễu + JPEG q25 | **0,000** | cả 12 trang báo “Không thấy khuông nhạc năm dòng” |

Ảnh chụp điện thoại, mờ nặng hoặc phân giải thấp sẽ hỏng ở **bước tách khuông** trước cả khi model chạy.

## 4. Giới hạn

- Dữ liệu là ảnh in tổng hợp từ một bộ dàn trang (Verovio + 3 phông), 17/18 bài là giai điệu sinh tự động, test chỉ có 4 bài. **Chưa kiểm trên ảnh chụp/scan thật, bản nhạc phức tạp hoặc kiểu dàn trang khác.** F1 = 1,0 là trong miền này, không nên suy ra cho ảnh ngoài đời.
- Chưa đọc: dấu hoá, dấu lặng, nốt móc, nốt chấm, hợp âm, hai khuông, khoá Fa, ảnh một hệ nhiều khuông. Ảnh ngoài phạm vi có thể cho kết quả sai mà không cảnh báo; vì vậy luôn có bước rà nốt.
- Không đọc nhịp số (4/4…): người học nhập “số phách mỗi ô nhịp”, mặc định đoán theo ô nhịp phổ biến nhất.
- Chưa so với Audiveris (tuỳ chọn trong PLAN).
- Giấy phép: tệp ảnh sinh từ Verovio và các phông kèm theo. Cần Codex rà giấy phép phông (Leipzig, Bravura, Gootville) trước khi đẩy ảnh lên repo công khai. Ảnh nằm trong `data/omr/` (30 MB).

## 5. Chạy lại

Cần Python 3.10+, Microsoft Edge (chỉ để dựng ảnh), GPU tuỳ chọn. Theo README, tạo venv ở đường dẫn ngắn:

```powershell
$LabVenv = Join-Path $env:TEMP "ai20k-day18"
python -m venv $LabVenv
$LabPython = Join-Path $LabVenv "Scripts\python.exe"
& $LabPython -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu118
& $LabPython -m pip install ultralytics verovio pillow numpy
```

Dựng dữ liệu, train, đo (từ gốc repo):

```powershell
& $LabPython vision/sources.py
& $LabPython vision/render.py
& $LabPython vision/build_dataset.py
& $LabPython vision/qa_overlay.py
& $LabPython vision/train.py --name final --epochs 40 --imgsz 960 --batch 2 --seed 0
& $LabPython vision/evaluate.py --weights runs/final/weights/best.pt --split val --tune --out docs/omr/val-metrics.json
& $LabPython vision/evaluate.py --weights models/final.pt --split test --conf 0.25 --tol 0.8 --imgsz 960 --out docs/omr/test-metrics.json
& $LabPython vision/stress.py --out docs/omr/stress-metrics.json
```

Chạy app có đọc ảnh (máy chủ chỉ lắng nghe 127.0.0.1):

```powershell
& $LabPython vision/server.py --port 8000
```

Mở `http://localhost:8000`, mục “Đọc bản nhạc từ ảnh”. Ảnh thử: `app/samples/omr/furusato-bars-hard.jpg` (bản nghiêng và nhiễu), `app/samples/omr/ex-17-clean.jpg`. Kiểm thử: `node --test "tests/piano/*.test.mjs"` và `& $LabPython -m unittest discover -s tests`.

## 6. Demo

`docs/demo/omr-1-doc-anh-ra-nhap.jpg` (tải ảnh → bản nháp, nốt đang chọn hiện hộp đỏ) và `docs/demo/omr-2-tap-va-goi-y.jpg` (sau khi xác nhận: tập từng nốt và Gợi ý). Đã thử tay: ảnh hợp lệ, ảnh PNG hỏng (báo lỗi, bản đang tập giữ nguyên), ảnh trắng (báo không thấy khuông), tệp không phải ảnh (HTTP 415).
