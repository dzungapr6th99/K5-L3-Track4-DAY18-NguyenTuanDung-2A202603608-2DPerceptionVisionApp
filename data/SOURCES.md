# Tài liệu nguồn & bàn giao dữ liệu bản nhạc số + ảnh bản nhạc (Antigravity)

Thư mục `data/` chứa danh mục bản nhạc số (`.musicxml`/`.mxl`), **bộ dữ liệu 103 bài ảnh/PDF bản nhạc thật có sẵn trên mạng** (**104 tệp / 334 trang**, **không tạo ảnh tổng hợp**) và liên kết YouTube đã xác minh cho MVP học piano Day 18.

- Danh mục có cấu trúc (tách riêng `scoreSource` và `sheetImageSource`): [`data/catalog.json`](catalog.json) (`schemaVersion: 1.2.0`)
- Tệp MusicXML/MXL import được ngay (`data/scores/`):
  - [`data/scores/furusato.musicxml`](scores/furusato.musicxml) — **Bài mẫu Nhật chính bàn giao cho Claude**
  - [`data/scores/momiji.musicxml`](scores/momiji.musicxml) — Bài Nhật thứ hai kiểm thử import
  - [`data/scores/chopin_prelude_op28_no4.mxl`](scores/chopin_prelude_op28_no4.mxl) — Bản `.mxl` hai tay Public Domain **ghép cặp đối chiếu 26/26 ô nhịp** với ảnh thật
- Kho ảnh PNG/JPG thật (`data/sheet_images/`): **16 tệp (15 bài)** từ Wikimedia Commons (nhạc Nhật cổ/dân ca, bản in cổ điển, ảnh chụp thật từ camera)
- Kho PDF khuông piano hai tay (`data/sheet_pdfs/mutopia/`): **88 tệp (88 bài / 318 trang A4)** từ Mutopia Project (14 nhà soạn nhạc, xác minh qua tệp `.rdf` chính thức)
- Bản sao giấy phép thượng nguồn: [`data/LICENSES/PrettyPitch-MIT.txt`](LICENSES/PrettyPitch-MIT.txt)

---

## 1. Thống kê nhanh bộ ảnh/PDF bản nhạc thật (103 bài / 334 trang)

| Nhóm nguồn cục bộ | Số bài | Số tệp | Tổng số trang | Bố cục / đặc điểm ảnh | Giấy phép đã xác minh |
| --- | ---: | ---: | ---: | --- | --- |
| **Mutopia Project (`data/sheet_pdfs/mutopia/`)** | 88 | 88 PDF | 318 | Khuông piano 2 tay khắc nét (A4), có số ô nhịp/ngón/sắc thái (14 nhà soạn nhạc: Chopin 20, Burgmüller 15, Bach 10, Satie 9, Beethoven 8, Grieg 6, Mozart 5, Mendelssohn 4, Brahms 3, Debussy 3, Bizet 2, Albéniz 1, Bartók 1, Behr 1) | Public Domain (61), CC BY-SA 4.0 (18), CC BY-SA 3.0 (4), CC BY-SA 2.5 (3), CC BY 3.0 (2) — xác minh từng bài qua `.rdf` |
| **Wikimedia Commons (`data/sheet_images/`)** | 15 | 16 PNG/JPG | 16 | Đa dạng miền ảnh thật: 9 bài Nhật (*Kōjō no Tsuki*, *Sakura Sakura* ×2, *Edo Lullaby*, *Aki no Yoru*, *Mushi no Kowe*, *Ware wa Uminoko*, *Aki-Ryou*, *Hanaichimonme*, *Hokkaido-ka 1940*) + 6 bài piano 2 tay (*Chopin Op. 28 No. 4*, *Satie Gymnopédie No. 1*, *Schumann Kinderszenen* ×2, *Beethoven Für Elise*, và ảnh chụp camera nghiêng thật *Mozart Alla Turca* 4032×3024) | Public Domain (11), CC BY-SA 4.0 (1), CC BY-SA 3.0 (1), CC BY-SA 2.0 de (1), CC BY 3.0 (1), CC BY 2.5 (1) |
| **Tổng cục bộ dùng cho đọc ảnh (OMR/Vision)** | **103** | **104** | **334** | Bao phủ đủ: khuông đơn, khuông piano 2 tay, bản khắc số, scan sách cổ 1900–1940 và ảnh chụp camera thật | **100% giấy phép mở / Public Domain** |

> **Gợi ý chia tập cho phần Vision (`RULES.md`):** Khi trích xuất trang để train/val/test, luôn **chia theo `itemId` (từng bài/nguồn) trước khi augmentation** để tránh rò rỉ dữ liệu giữa các trang của cùng một bản nhạc. Có thể giữ các bản scan cổ (`aki_no_yoru_1900.jpg`, `tokuhon_1910_*.jpg`) và ảnh chụp camera nghiêng (`mozart_alla_turca_photo.jpg`) trong tập đánh giá độ bền ngoài phân phối (*out-of-domain test*).

---

## 2. Bàn giao cho Claude (MusicXML) và cặp đối chiếu Ảnh + MusicXML

### A. Bài Nhật mẫu import ngay vào MVP (giao Claude)
- **Bài chọn:** **ふるさと / Furusato (Hometown)** — [`data/scores/furusato.musicxml`](scores/furusato.musicxml)
  - **Quyền sử dụng:** Tác phẩm gốc (1914) của 岡野貞一 (1878–1941) và 高野辰之 (1876–1947) thuộc **Public Domain**; tệp MusicXML của `wavtechyukky/PrettyPitch` thuộc **MIT License** (`data/LICENSES/PrettyPitch-MIT.txt`, mục `NOTICE` không hạn chế thư mục `examples/`).
  - **Kiểm thử trực tiếp với `app/js/musicxml.js` + `app/js/teaching.js`:** 18 ô nhịp (đoạn demo 8 ô nhịp gợi ý: **ô nhịp 3–10**), 45 nốt tay phải đơn âm, tầm âm `C4–D5`, **0 cảnh báo**, **0 nốt thiếu gợi ý ngón**, 5 phân đoạn thế tay.
  - **Lưu ý kỹ thuật:** File gốc đặt `tempo=120` cho tổng hợp giọng hát (khuyến nghị phát chậm `0.5x–0.7x`); nốt Si giáng (`Bb4`, MIDI 70) ký hiệu đẳng âm `A#4`; không có `<fingering>`/`<harmony>` sẵn.
- **Bài Nhật import thứ hai:** [`data/scores/momiji.musicxml`](scores/momiji.musicxml) (*もみじ / Momiji*, cùng nguồn MIT + Public Domain; 17 ô nhịp, 60 nốt `C4–D5`, 0 cảnh báo, 0 nốt thiếu gợi ý ngón).

### B. Cặp Ảnh + MusicXML đã đối chiếu từng ô nhịp
- **Chopin — Prélude No. 4 in E Minor, Op. 28** (buồn, chậm `Largo ~50 BPM`, khuông piano 2 tay):
  - **Ảnh bản nhạc thật:** [`data/sheet_images/chopin_prelude_op28_no4_p1.png`](sheet_images/chopin_prelude_op28_no4_p1.png) (`1444×1290`, 1 trang đầy đủ, First German Edition ca. 1839, **Public Domain**).
  - **Tệp `.mxl` ghép cặp:** [`data/scores/chopin_prelude_op28_no4.mxl`](scores/chopin_prelude_op28_no4.mxl) (từ `musetrainer/library`, có thẻ nhúng `<rights>Public Domain</rights>`, 26 ô nhịp / 602 nốt).
  - **Đối chiếu ô nhịp:** Đã so khớp trực quan 4 hệ khuông bản in với đầu ra parser — **khớp 26/26 ô nhịp** (`pairedWithMusicXml: true`).

---

## 3. Tổng hợp 5 bài ưu tiên (bản nhạc số, nguồn ảnh/PDF thương mại & YouTube)

Cả 5 bài ưu tiên đều có bản quyền thương mại, chỉ có sách in hoặc PDF trả phí nên chỉ lưu URL trang nguồn, số trang PDF và liên kết YouTube đã xác minh qua oEmbed trong [`data/catalog.json`](catalog.json):

| Bài ưu tiên | Nguồn ảnh / PDF thương mại (số trang) | YouTube bản gốc (xác minh) | YouTube bản phối / tham khảo |
| --- | --- | --- | --- |
| **千本桜 / Senbonzakura (Piano Ballad)** | Piascore `#146508` (3 trang), Kokomu `#23025` (3 trang), PDF trả phí | [WhiteFlame official (`shs0rAiwsGQ`)](https://www.youtube.com/watch?v=shs0rAiwsGQ) | Để trống `arrangement`; tách cover Wagakki Band từ `PLAN.md` (`bOdbCsS9cjA`) và video piano ballad tham khảo (`Xzqwwx7M77E`) vào `referenceVideos`. |
| **朧月 / Hazy Moon (Mafumafu)** | Piascore `#10242` & Kokomu `#1247` (Fukane, 4 trang), Canon Score `#2330` | [まふまふちゃんねる (`8oBp3OLXQ8Q`)](https://www.youtube.com/watch?v=8oBp3OLXQ8Q) | Khớp đúng bản phối piano 4 trang của người phối: [深根 / Fukane (`F2SA4JMvc5U`)](https://www.youtube.com/watch?v=F2SA4JMvc5U). |
| **ザナルカンドにて / To Zanarkand (FFX)** | Square Enix Piano Collection (sách in/PDF); Canon Score `#4848` (2 trang), `#4911` (3 trang) | [SQUARE ENIX MUSIC (`sy-nrLiAwZI`)](https://www.youtube.com/watch?v=sy-nrLiAwZI) | Bản phối acoustic chính thức (`D3gtvXy9Kv8`); người biểu diễn Piano Collections (`9osyZ7lxC_8`). |
| **エアリスのテーマ / Aerith's Theme (FFVII)** | Square Enix Piano Collection; Kokomu `#192589` (2 trang Simplified), `#153540` (3 trang sơ cấp) | [スクウェア・エニックス (`l5np3Un-ELU`)](https://www.youtube.com/watch?v=l5np3Un-ELU) | Biểu diễn Piano Collections (`1MjhHtQcS2o`); Remake/Orchestra chính thức (`bC2ZX9FenFI`, `rXUq2EGCROg`). |
| **すずめ / Suzume feat. 十明 (RADWIMPS)** | Yamaha Print Gakufu `#497776` (5 trang sơ cấp), Piascore `#181415` (6 trang C trưởng) | [RADWIMPS (`Xs0Lxif1u9E`)](https://www.youtube.com/watch?v=Xs0Lxif1u9E) | Để trống `arrangement`; ghi 3 video bản phối sơ cấp chậm (`QIWKECtX3a4`, `eRGpnvYEFoU`, `tbbq5Ch6F34`) ở `referenceVideos`. |

### Làm rõ bài **Hazy Moon / 朧月**
- Đã xác minh `8oBp3OLXQ8Q` đúng là MV gốc **`[MV] 朧月／まふまふ [オリジナル曲]`** trên `まふまふちゃんねる`.
- Đã tách biệt rõ với **『朧月』(Hazy Moon)** của **minato (流星P) feat. 初音ミク** và bài *shoka* công cộng năm 1914 **『朧月夜』(Oborozukiyo)** của **岡野貞一**.

---

## 4. Nguồn khuông piano Nhật mở trên IMSLP (tải thủ công)

Qua IMSLP MediaWiki API, đã xác minh thêm các bản PDF khuông piano có giấy phép mở nhưng IMSLP đặt cổng xác nhận điều khoản HTML trước URL tải trực tiếp nên không tải tự động, chỉ ghi nguồn trong `data/catalog.json`:
- **荒城の月 / Kōjō no Tsuki** — `PMLP138660-Kojo_no_Tsuki_(Moon_over_the_Ruined_Castle).pdf` + `.zip` (Flute & Piano, Noteflight/MusicXML, Meg Noah 2024 gắn CC0 1.0 trên nền đệm piano CC BY-NC 3.0 của Shin-Itchiro Yokoyama).
- **浜辺の歌 / Hamabe no Uta** — `PMLP139676-Narita_Tamezo_Hamabe_no_Uta.pdf` (2 trang, Voice & Piano, CC BY 3.0) và `PMLP139676-Hamabe_no_Uta.pdf` (CC BY-SA 4.0).
- **もみじ / Momiji** — `PMLP1551888-momiji_score.pdf` (CC0 1.0) và `PMLP1551888-momiji.pdf` (Violin & Piano, CC BY-SA 4.0).
- **さくらさくら / Sakura Sakura** — `PMLP109485-Sakura_Sakura.pdf` (1 trang piano solo, CC BY-SA 3.0, Michael Morales).
- **憾 / Urami (Regret)** — `PMLP959595-GrudgeUrami.pdf` (piano solo gốc của Rentarō Taki ~1900, Public Domain).
