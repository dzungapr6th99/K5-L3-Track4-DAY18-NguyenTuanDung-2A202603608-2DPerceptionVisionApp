# Piano Tập Nốt — app học piano từ bản nhạc số (MVP)

Web app tĩnh, không cần cài thư viện và không có bước build. Đầu vào là bản nhạc số `.musicxml` hoặc `.mxl`. App không làm OCR và không nhận ảnh.

## Chạy

Cần Python 3 (chỉ để mở máy chủ tĩnh) và trình duyệt Chrome, Edge hoặc Firefox bản mới. Chạy từ gốc repo:

```powershell
python -m http.server 8000 --directory app
```

Mở <http://localhost:8000>. Phải mở qua `http://`, không mở bằng `file://`, vì app dùng ES module.

Tải bài MuseTrainer (tuỳ chọn, cần mạng, một lần):

```powershell
python scripts/fetch_musetrainer_sample.py
```

Chạy kiểm thử (Node 22 trở lên, không cần cài gì):

```powershell
node --test "tests/piano/*.test.mjs"
```

## Cách dùng

1. **Mở bản nhạc:** chọn tệp, hoặc chọn bài mẫu rồi bấm *Mở bài mẫu*. Mở lỗi thì app báo tiếng Việt và giữ nguyên bản đang tập.
2. **Nghe mẫu:** chọn ô nhịp từ–đến (mặc định tối đa 8 ô nhịp đầu), chọn tốc độ 100/75/50/25%, bấm *Phát*. Phím sáng theo nốt và trường độ (xanh dương = tay phải, cam = tay trái), có dải nốt rơi phía trên. *Dừng* ngắt ngay, bấm *Phát* lại để nghe từ đầu đoạn.
3. **Tập từng nốt:** chọn tay phải, trái hoặc hai tay. App phát nốt cần bấm (tắt được), bạn bấm phím trên đàn. *Tiếp* và *Lùi* chuyển bước, *Gợi ý* sáng phím và liệt kê: tên phím, tay, ngón, thế tay, hợp âm. Mỗi dòng ghi nguồn: “ghi trong bản nhạc”, “chú thích của bài”, “suy ra từ thế tay đã chú thích” hoặc “app tự gợi ý, chỉ để tham khảo”.

## Dữ liệu gợi ý lấy từ đâu

| Thông tin | Thứ tự ưu tiên |
| --- | --- |
| Số ngón | `<fingering>` trong MusicXML → suy từ thế tay đã chú thích (cái ở `thumb` = ngón 1, đi lên 1–5; tay trái đảo chiều) → app tự gợi ý (chỉ tay phải, nốt đơn, cửa sổ 5 bậc) → “chưa có gợi ý ngón”. |
| Thế tay | Tệp chú thích `.json` → app tự tính cho tay phải → “chưa có thông tin thế tay”. Báo “Đặt tay” ở nốt đầu và “Đổi thế tay” ở nốt đầu đoạn mới. |
| Hợp âm | `<harmony>` trong MusicXML hoặc `chords` trong tệp chú thích. Hợp âm chỉ có hiệu lực đến hết ô nhịp chứa ký hiệu; ô nhịp không có ký hiệu thì báo chưa ghi hợp âm. |
| Thế tay hợp âm | Nút **Gợi ý** vẽ bàn tay, tô tím ngón cần bấm và ghi nốt ngay phía trên đầu ngón. Ví dụ với C trưởng, tay phải dùng `1–3–5` cho `C4–E4–G4`. Đây là thế tham khảo để tập riêng hợp âm. Phím màu xanh lá là nốt cần bấm để chuyển bước trong bài. |

Tệp chú thích (tuỳ chọn, chọn sau khi mở bản nhạc). `measure` tính từ 1, `beat` tính theo phách đen từ 1:

```json
{
  "source": "ai rà, khi nào",
  "handPositions": [{ "hand": "right", "measure": 1, "beat": 1, "thumb": "C4", "label": "Thế tay Đô" }],
  "chords": [{ "measure": 1, "beat": 1, "symbol": "C" }]
}
```

## Bài mẫu

| Bài | Nguồn và quyền | Có trong repo? |
| --- | --- | --- |
| `samples/c-position-demo.musicxml` + `.annotations.json` | Bài gốc viết cho dự án này, phát hành CC0. Có `<fingering>` ở ô nhịp 1–2, `<harmony>` ở ô nhịp 1–4 và 8 (ô nhịp 5–7 cố ý để trống), thế tay Đô rồi đổi sang thế tay Sol ở ô nhịp 5. | Có |
| Ode to Joy (Easy variation), Torby Brand phối, từ [MuseTrainer](https://github.com/musetrainer/library) | MuseTrainer mô tả kho là public domain, nhưng **quyền của bản phối cụ thể chưa được xác minh** (việc của Antigravity). Bản này không ghi số ngón, hợp âm hay thế tay, đúng ra là ca “thiếu chú thích”. | Không. `fetch_musetrainer_sample.py` tải về, thư mục nằm trong `.gitignore` |

Lưu ý: bản Ode to Joy này ở giọng Sol trưởng, tay phải bắt đầu ở `B4`, nên **không** nằm trong thế tay Đô như ví dụ `E4 → ngón 3` ở PLAN.md. Ví dụ đó được kiểm bằng bài mẫu gốc (ô nhịp 1 và 3).

## Đánh giá mã dùng lại

- **MuseTrainer:** dùng làm nguồn nhạc mẫu (tải bằng script, không copy mã).
- **[Pianly](https://github.com/KeerCode/Pianly) (MIT, © 2026 KeerCode):** đã đọc README và giấy phép, **không dùng lại mã**. Pianly là app desktop Tauri, vẽ khuông bằng Verovio, nghe qua micro/MIDI. Tích hợp đòi hỏi chuỗi build Rust/Node và không có sẵn số ngón, thế tay hay hợp âm có chú thích, nên không nhanh hơn viết mới. Không có dòng mã nào của Pianly trong repo này nên không phát sinh nghĩa vụ giữ thông báo MIT. Nếu sau này lấy mã, phải giữ giấy phép MIT và ghi upstream.
- Phần còn lại (đọc XML/zip, đọc MusicXML, tiếng piano Web Audio, gợi ý) viết mới trong `app/js/`, không phụ thuộc gói ngoài.

## Giới hạn đã biết

- **Chỉ partwise.** `score-timewise` bị từ chối. Nốt không cao độ (nhạc cụ gõ) bị bỏ qua.
- **Bỏ qua hoặc không mở rộng:** nốt trang trí (grace), dấu lặp và ô nhịp 1./2. (phát một lần, có cảnh báo), đổi tempo (chỉ dùng tempo đầu, có cảnh báo), dấu luyến khác cao độ (chỉ xử lý nốt nối cùng cao độ), `<transpose>`, ký hiệu hợp âm dạng bậc (function). Có ghi chú trong khung “Lưu ý” khi gặp.
- **Tay phải/trái** suy theo khoá nhạc (khoá Fa → tay trái). Bản nhạc nhiều bè bị gộp.
- **Tự gợi ý ngón rất đơn giản:** chỉ tay phải, nốt đơn, cửa sổ 5 bậc diatonic, ngón cái ở nốt thấp nhất của cửa sổ; không tính chéo ngón, ngón cái luồn, dấu hoá đen hay câu nhạc. Chỉ để tham khảo, không thay giáo viên. Tay trái và hợp âm nhiều nốt chỉ có ngón khi bản nhạc hoặc chú thích cung cấp.
- **Hợp âm** chỉ nhận các kiểu: trưởng, thứ, bảy, trưởng bảy, thứ bảy, giảm, tăng, sus2/sus4, sáu. Kiểu khác chỉ hiện tên gốc kèm cảnh báo. Gợi ý đặt ngón cho hợp âm dùng thể gốc. Hợp âm có nốt trầm khác nốt gốc chỉ hiện ký hiệu và các nốt thành phần. Cách ghi nốt `#`/`b` theo gốc hợp âm, có thể không đúng chính tả cho mọi giọng.
- **Đầu vào của người học:** chỉ nhận bấm chuột/chạm trên đàn ảo. Chưa có MIDI keyboard, micro hay camera. Không kiểm nhịp, chỉ kiểm đúng phím.
- **Tiếng piano là tổng hợp** (cộng hưởng sóng sin), không phải mẫu âm thật. Chưa có pedal.
- Không có phần mềm thị giác. Đây là phân tích dữ liệu có cấu trúc (xem mục “Yêu cầu riêng của Day 18” ở `PLAN.md`: cần xác nhận với Coach).
- Trình duyệt cần `DecompressionStream` để mở `.mxl` (Chrome 80+, Firefox 113+, Safari 16.4+).
- Chưa thử trên thiết bị cảm ứng thật và chưa có bài kiểm tự động cho phần âm thanh/giao diện (đã thử tay trên Chromium trong app: mở, phát, dừng, phát lại, Gợi ý, mở file hỏng).

## Cấu trúc

```
app/index.html, style.css      giao diện
app/js/xml.js, zip.js          đọc XML và .mxl
app/js/musicxml.js             MusicXML -> nốt, ô nhịp, hợp âm, ngón
app/js/theory.js               tên nốt, hợp âm tiếng Việt
app/js/teaching.js             thế tay, số ngón, nội dung nút Gợi ý
app/js/timeline.js, player.js  chọn đoạn, phát, tập
app/js/audio.js, keyboard.js   tiếng piano, đàn ảo, nốt rơi
app/samples/                   bài mẫu (+ index.json)
tests/piano/                   kiểm thử Node
scripts/fetch_musetrainer_sample.py
```

## Đọc bản nhạc từ ảnh (thêm sau)

Mục “Đọc bản nhạc từ ảnh” trong app cho tải ảnh PNG/JPG khuông Sol in rõ, nhận nốt bằng YOLO11n đã fine-tune, cho người học rà và sửa nốt rồi dùng lại Phát, Tập từng nốt và Gợi ý. Cần chạy bằng `python vision/server.py` (máy chủ tĩnh `python -m http.server` vẫn mở được MusicXML nhưng không có API đọc ảnh). Dữ liệu, số đo, lỗi và giới hạn: [docs/omr/README.md](../docs/omr/README.md). Mã phía trình duyệt: `js/omr.js` (giao diện) và `js/omrscore.js` (bản nháp -> score).
