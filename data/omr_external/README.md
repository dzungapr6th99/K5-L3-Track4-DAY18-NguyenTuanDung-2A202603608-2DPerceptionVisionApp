# Bổ sung ảnh bản nhạc nguồn bằng OMR (`data/omr_external/`)

Thư mục này chứa kết quả trích xuất OMR bằng **Audiveris 5.11.0** từ các ảnh bản nhạc Nhật thật có quyền sử dụng rõ ràng trong `data/sheet_images/`, được lưu **tách biệt hoàn toàn** với `data/omr/`, `app/`, `weights` và tập test hiện tại để không ảnh hưởng lượt train của Claude.

- **Công cụ & phiên bản:** [Audiveris 5.11.0](https://github.com/Audiveris/audiveris/releases/tag/5.11.0) (`Audiveris.exe -batch -transcribe -save -export`)
- **Ánh xạ đúng 3 lớp YOLO hiện có (`data/omr/dataset/data.yaml`):**
  - `0`: `filled_head` ← `NOTEHEAD_BLACK`
  - `1`: `hollow_head` ← `NOTEHEAD_VOID`
  - `2`: `whole_head` ← `NOTEHEAD_WHOLE`
- **Đối chiếu `data/omr/split.json`:** Tất cả 7 `score_id` (`ext-*`) đều **không trùng** với bất kỳ `score_id` nào trong `train` (11 bài), `val` (3 bài) hay `test` (`ex-01`, `ex-06`, `ex-17`, `furusato-bars`).
- **Tệp bàn giao chính:**
  - [`manifest.json`](manifest.json) — Manifest đầy đủ (nguồn, giấy phép, công cụ, phiên bản, kiểm tra `split.json`, kết quả rà overlay và phần cần gán tay)
  - [`manifest.csv`](manifest.csv) — Bảng 12 crop theo hệ khuông (tương thích cấu trúc cột với `data/omr/manifest.csv`)
  - [`yolo/data.yaml`](yolo/data.yaml), `yolo/systems/{images,labels}/` (12 crop theo hệ) và `yolo/full_page/{images,labels}/` (4 trang đầy đủ)
  - `audiveris/` — Tệp `.omr` và `.mxl` nháp xuất trực tiếp từ Audiveris 5.11.0
  - `notes/` — Tệp `.notes.json` tách riêng phần cao độ, trường độ và thứ tự nốt theo ô nhịp (đọc qua `app/js/musicxml.js`, 0 cảnh báo)
  - `overlays/` — Ảnh vẽ đè hộp kiểm nhãn (`Đỏ=0: filled_head`, `Xanh dương=1: hollow_head`, `Xanh lá=2: whole_head`) đã rà trực tiếp với ảnh gốc

---

## Kết quả chạy Audiveris 5.11.0 & rà trực quan ảnh overlay (7 ảnh thử nghiệm)

| `score_id` | Ảnh nguồn & giấy phép | Kết quả Audiveris | Hộp đầu nốt (`.omr` → YOLO) | Số nốt (`.mxl`) | Kết quả rà ảnh vẽ đè (`overlays/`) & việc cần làm |
| --- | --- | --- | --- | ---: | --- |
| `ext-kojo-no-tsuki-d-minor` | `kojo_no_tsuki_d_minor.jpg` (`CC BY-SA 3.0`) | Đủ `.omr` + `.mxl` | **49/49** (`42` đen, `7` trắng) · 4 crop | 47 (0 cảnh báo) | **Sạch 100% hộp (0 FP / 0 FN trên cả 4 hệ `s0–s3`)**. Hộp YOLO sẵn sàng cân nhắc đưa vào `train`. Nếu dùng `.mxl` làm đáp án cao độ/trường độ cần rà 2 nốt bị lệch so với 49 hộp (bài có 1 dấu giáng Bb, 1 dấu thăng C#, dấu chấm dôi). |
| `ext-tokuhon-1910-mushi-no-kowe` | `tokuhon_1910_mushi_no_kowe.jpg` (`Public Domain`, 1910) | Đủ `.omr` + `.mxl` | **61/61** (`61` đen) · 4 crop | 61 (0 cảnh báo) | **Sạch 100% hộp (0 FP / 0 FN trên cả 4 hệ `s0–s3`)**, khớp 61/61 nốt với `.mxl` ngay trên ảnh scan sách Nhật cổ 1910 có lời dưới khuông. Rất tốt để bổ sung miền ảnh scan thật vào `train`. |
| `ext-sakura-sakura-melody` | `sakura_sakura_melody.png` (`CC BY-SA 2.0 de`) | Đủ `.omr` + `.mxl` | **50/51** (`39` đen, `11` trắng) · 2 crop | 49 (0 cảnh báo) | `s0` (26/26) **sạch 100%**. **`s1` bị sót đúng 1 nốt tròn cuối bài** (ô 15, nốt `E4`, lớp `2: whole_head`, vùng `x≈2498, y≈471`). Cần gán tay thêm 1 hộp `whole_head` ở `s1` trước khi nhập `s1` vào `train`. |
| `ext-tokuhon-1910-ware-wa-uminoko-p1` | `tokuhon_1910_ware_wa_uminoko_p1.jpg` (`Public Domain`, 1910) | Đủ `.omr` + `.mxl` | **25/26** (`22` đen, `3` trắng) · 2 crop | 24 (0 cảnh báo) | `s0` (13/13) **sạch 100%**. **`s1` bị sót 1 nốt đen** (đầu ô nhịp 6 giữa hộp `0#17` và `0#18`, trên chữ `イ`, lớp `0: filled_head`), và Audiveris báo dư `1/4` nhịp ở ô 2. Cần gán tay bổ sung 1 hộp ở `s1` trước khi nhập `s1` vào `train`. |
| `ext-sakura-sakura-song` | `sakura_sakura_song.png` (`CC BY 2.5`, 727×612) | Bỏ qua tại bước `SCALE` | 0 | — | Khoảng cách dòng kẻ nhỏ hơn ngưỡng tối thiểu của Audiveris 5.11.0; **cần gán tay toàn bộ hộp & đáp án** (hoặc dùng nguồn độ phân giải cao hơn). |
| `ext-edo-lullaby-japan` | `edo_lullaby_japan.png` (`CC BY 3.0`, 849×377) | Bỏ qua tại bước `SCALE` | 0 | — | Khoảng cách dòng kẻ nhỏ hơn ngưỡng tối thiểu của Audiveris 5.11.0; **cần gán tay toàn bộ**. |
| `ext-hanaichimonme-score` | `hanaichimonme_score.png` (`Public Domain`, 652×740) | Bỏ qua tại bước `SCALE` | 0 | — | Ảnh scan nhỏ hơn ngưỡng `SCALE` của Audiveris 5.11.0; **cần gán tay toàn bộ**. |

---

## Gợi ý bàn giao cho Claude (sau lượt train hiện tại)

- **Sẵn sàng cân nhắc nhập thêm vào `train` (chỉ ở lượt train sau, giữ nguyên `val`/`test`):** **10 crop theo hệ đã rà sạch `0 FP / 0 FN`** (`4` crop từ `ext-kojo-no-tsuki-d-minor`, `4` crop từ `ext-tokuhon-1910-mushi-no-kowe`, `s0` từ `ext-sakura-sakura-melody`, `s0` từ `ext-tokuhon-1910-ware-wa-uminoko-p1` — tổng **149 hộp đầu nốt** trên ảnh thật).
- **Nếu muốn lấy trọn vẹn cả 12 crop (187 hộp, thêm lớp `whole_head` thật):** Gán tay bổ sung **2 hộp bị sót** đã định vị sẵn trong `overlays/` (`1 whole_head` ở `sakura_sakura_melody__s1` và `1 filled_head` ở `tokuhon_1910_ware_wa_uminoko_p1__s1`).
- **Quy tắc chia tập:** Giữ toàn bộ các crop của cùng một `score_id` trong cùng một split (`train`) và không động vào 4 bài trong `data/omr/split.json` (`test`).
