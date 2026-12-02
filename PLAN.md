# MVP · App học piano từ bản nhạc số

Người mới học tải bản nhạc số, nghe app phát mẫu trên piano ảo và tập từng nốt. Khi bấm **Gợi ý**, app hiện phím cần bấm, tay và số ngón nếu có, vị trí đặt tay và hợp âm đã ghi trong bản nhạc hoặc bài học.

## Nguồn bản nhạc và mã

- **Thư viện bài tập.** Ưu tiên nhạc Nhật buồn, chậm, có bản phối piano dễ tập. Antigravity tìm bản nhạc số, ảnh bản nhạc và link YouTube của nghệ sĩ hoặc nhà phát hành. [MuseTrainer MusicXML Library](https://github.com/musetrainer/library) dùng làm nguồn thử import trong lúc chờ có bản nhạc Nhật phù hợp.
- **Nếu muốn fork app có sẵn.** [Pianly](https://github.com/KeerCode/Pianly) là lựa chọn để Claude đánh giá. Repo dùng [giấy phép MIT](https://github.com/KeerCode/Pianly/blob/main/LICENSE) và đã có import MusicXML, phát chậm và tập từng nốt. Nếu dùng lại mã, giữ thông báo bản quyền và giấy phép, ghi rõ upstream và phần Claude bổ sung. Repo hiện tại vẫn là nơi chứa bài làm và báo cáo Day 18.

## Thu thập dữ liệu giao Antigravity

Tìm theo cả tên tiếng Nhật và tên quốc tế. Ưu tiên bốn nhóm dưới đây, chọn 4–8 ô nhịp phù hợp người mới nếu bản phối có quyền sử dụng rõ ràng.

| Bài ưu tiên | Điểm bắt đầu |
| --- | --- |
| **Senbonzakura / 千本桜** | Tìm đúng bản piano ballad với từ khóa `千本桜 バラード ピアノ 楽譜`. Có thể ghi link bản chính thức làm tham chiếu riêng và tiếp tục tìm video đúng bản phối ballad. [Wagakki Band](https://www.youtube.com/watch?v=bOdbCsS9cjA) |
| **Hazy Moon / 朧月** | Giả định ban đầu là bài của Mafumafu. Đối chiếu tên gốc và nghệ sĩ trước khi ghép tệp bản nhạc. [MV của Mafumafu](https://www.youtube.com/watch?v=8oBp3OLXQ8Q) |
| **Final Fantasy OST** | Ưu tiên `To Zanarkand` (FFX) và `Aerith’s Theme` (FFVII). [Zanarkand trên YouTube](https://www.youtube.com/watch?v=sy-nrLiAwZI) · [Square Enix Piano Collection](https://www.jp.square-enix.com/music/sem/page/CrystallineResonance/ffpc/en/) |
| **Suzume / すずめ** | Ưu tiên bài chủ đề của RADWIMPS feat. Toaka. [Video chính thức](https://www.youtube.com/watch?v=Xs0Lxif1u9E) |

- **Bản nhạc số.** Tìm MusicXML hoặc MXL từ trang nghệ sĩ, nhà xuất bản, người phối hoặc thư viện mở. Lưu tệp vào repo khi quyền của bản phối cho phép. Nếu chỉ có trang mua hoặc quyền chưa rõ, lưu URL trang nguồn và trạng thái để phân biệt với bài đã import được. Dùng API hoặc nguồn có cho phép tải tự động khi crawl.
- **Ảnh bản nhạc.** Thu thập PNG, JPG hoặc trang PDF có sẵn trên mạng để chuẩn bị cho đầu vào ảnh sau này. Ưu tiên khuông piano rõ nét, đủ trang, và ảnh có MusicXML của đúng bản phối để đối chiếu. Chỉ ghép hai nguồn khi đã so khớp bản phối và ô nhịp. Ghi URL nguồn, số trang, giấy phép và đường dẫn file nếu được phép lưu. Ảnh có thể có mục riêng dù chưa tìm được MusicXML.
- **Link YouTube.** Lưu video từ kênh nghệ sĩ, nhà phát hành hoặc người trực tiếp biểu diễn bản phối. Tách link bản gốc khỏi link bản phối nếu cả hai đều có. Nếu chưa xác minh được link, để trống. Áp dụng ưu tiên góc quay từ trên xuống cho video minh họa thế tay khi có.
- **Đầu ra bàn giao.** Ghi danh mục ở `data/catalog.json`. Mỗi mục có tên gốc và tên quốc tế, nghệ sĩ hoặc tác giả, người phối nếu biết, URL nguồn, giấy phép và URL bằng chứng nếu có, đường dẫn file cục bộ nếu có, URL YouTube và loại video, trạng thái xác minh. Ghi riêng tệp MusicXML và ảnh/PDF để app biết bài nào import được ngay và bài nào dành cho đọc ảnh. Đưa cho Claude một bài mẫu import được khi tìm thấy.

## Phạm vi MVP giao Claude

| Tính năng | Tiêu chí nghiệm thu |
| --- | --- |
| Mở bản nhạc số | Nhận `.musicxml` và `.mxl`. Mở được bài mẫu và một file hợp lệ khác. Báo lỗi tiếng Việt khi mở file hỏng hoặc gặp ký hiệu ngoài phạm vi. |
| Phát mô phỏng | Có tiếng piano, phím sáng theo các nốt và trường độ, có phát, dừng và giảm tốc độ. Dùng một đoạn nhẹ, chậm 4–8 ô nhịp để demo. |
| Tập từng nốt | Có nút **Tiếp** và **Gợi ý**. Khi bấm **Gợi ý**, nêu tên phím, tay, ngón và vị trí đặt tay nếu có đủ dữ liệu. |
| Số ngón | Ưu tiên số ngón đã ghi trong MusicXML. Với bài mẫu tay phải đã gán thế tay Đô, có thể dùng `C4–G4 → 1–5`. Ghi rõ số ngón do bản nhạc cung cấp hay do app gợi ý. Với đoạn ngoài phạm vi, hiển thị rằng chưa có gợi ý ngón. |
| Thế tay và hợp âm | Hiển thị riêng vị trí đặt tay và hợp âm. Lấy hợp âm từ ký hiệu trong MusicXML hoặc chú thích đã rà của bài mẫu. Nếu đoạn có đổi thế tay đã được chú thích, báo ở nốt đầu đoạn mới. |

Luồng demo có thể chỉ dùng tay phải, từng nốt. Giữ một đoạn ngắn có số ngón và hợp âm được chú thích để minh họa đầy đủ. Tham khảo định dạng chính thức của [MusicXML về số ngón](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/fingering/) và [trường hợp âm](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/harmony/).

## Phân công

| Người phụ trách | Việc nhận |
| --- | --- |
| **Claude** | Chủ phần app. Quyết định scaffold hoặc tích hợp mã MIT nếu có lợi. Làm luồng mở bản, phát, tập, gợi ý và ghi lệnh chạy. |
| **Antigravity** | Chủ phần thu thập bản nhạc số, ảnh bản nhạc và link YouTube. Tạo `data/catalog.json`, xác minh nguồn và quyền của bản phối, chọn bài Nhật phù hợp làm demo. |
| **Codex** | Đối chiếu rubric, kiểm thử app khi Claude bàn giao, rà giấy phép và tích hợp bằng chứng demo, hướng dẫn chạy và báo cáo. |

## Kiểm thử khi bàn giao

1. Mở bài mẫu và một file khác. Đối chiếu vài nốt, trường độ và số ô nhịp với bản gốc.
2. Phát ở tốc độ thường và tốc độ chậm. Kiểm tra phím sáng đúng lúc, nút dừng hoạt động và bản nhạc có thể phát lại.
3. Tập đến nốt `E4` trong đoạn thế tay Đô. Gợi ý phải chỉ được tay phải, ngón giữa số 3 và ngón cái đặt ở `C4`. Kiểm một đoạn có ghi hợp âm và một đoạn thiếu chú thích.
4. Thử một file hỏng. Mở lại bản đang tập và lưu ảnh hoặc clip demo thật trong `docs/demo/`.

## Đọc bản nhạc từ ảnh · Giao Claude

Người học tải ảnh PNG hoặc JPG bản nhạc. App dùng model đã fine-tune để đọc nốt, cho người học xem và sửa kết quả, rồi chuyển bản nhạc đã xác nhận sang trình phát và phần tập từng nốt hiện có. Model đọc **ảnh tải lên ở thời điểm chạy app**. Luồng mở MusicXML vẫn dùng được.

### 1. Chốt phạm vi và chuẩn bị dataset

- Bản đầu hỗ trợ ảnh in rõ, khóa Sol, giai điệu tay phải đơn âm, mỗi hệ có một khuông. Chọn bài không có dấu hóa, dấu lặng, dấu nối, cờ hay gạch nối trường độ. Đọc ba loại nốt là đen, trắng và tròn. Hai tay, ảnh nghiêng mạnh, nhiều bè và nhận diện hợp âm trực tiếp từ ảnh để sau. Bài ngoài phạm vi cần cảnh báo nếu phát hiện được và luôn phải qua bước rà nốt.
- Dùng `data/catalog.json` và `data/SOURCES.md` để tìm ảnh có quyền rõ ràng. Hai file `furusato.musicxml` và `momiji.musicxml` hiện là bản nhạc số. Chỉ dùng làm đáp án cho ảnh nếu đã đối chiếu từng ô nhịp của đúng bản phối. Có thể tuyển chọn thêm ảnh khuông in từ [DoReMi](https://github.com/steinbergmedia/DoReMi), kiểm giấy phép của file được chọn và xác nhận cách trích ảnh/nhãn trước khi tải cả bộ.
- Gán hộp quanh **đầu nốt** để tâm hộp phản ánh đúng cao độ. Ba nhãn là `filled_head`, `hollow_head`, `whole_head`. Với ảnh trong phạm vi đã chốt, ánh xạ lần lượt sang 1, 2, 4 phách. Chuẩn bị thêm đáp án có thứ tự thực tế theo ô nhịp, gồm cao độ và trường độ. Có thể lấy nhãn nháp từ nguồn công khai, nhưng sửa và rà thủ công phần ảnh tự tuyển chọn, ghi số ảnh và số nốt đã rà.
- Tạo manifest ghi `image_id`, `score_id`, trang, nguồn, giấy phép, đường dẫn ảnh/nhãn và split. Chia theo **bản nhạc gốc** trước khi cắt hoặc tăng cường. Mọi trang, ảnh chụp lại và crop của một bài ở chung split. Rà toàn bộ nhãn test rồi giữ tập đó riêng. Mốc khởi đầu đề xuất là 60–120 crop từ khoảng 12 bài trở lên, có đủ ba lớp ở train và val. Báo số thực tế và phạm vi nếu dữ liệu nhỏ hơn.

#### Bổ sung ảnh nguồn bằng OMR · Giao Gemini

- Chọn vài ảnh có sẵn trong `data/sheet_images/` phù hợp phạm vi MVP và có quyền dùng rõ. Dùng Audiveris hoặc công cụ OMR tương đương để xuất MusicXML/MXL nháp. Tách phần cao độ, trường độ và thứ tự nốt khỏi phần nhãn hộp trên ảnh. Nếu trích được tọa độ đầu nốt từ `.omr`, kiểm bằng ảnh vẽ đè rồi xuất đúng thứ tự lớp hiện có. Nếu chỉ xuất được MusicXML hoặc hộp chưa khớp, ghi rõ chỗ cần gán tay.
- Lưu mẫu, ảnh kiểm nhãn và manifest riêng dưới `data/omr_external/`, có tên công cụ, phiên bản, nguồn, giấy phép, `score_id` và trạng thái rà nhãn. Đối chiếu với `data/omr/split.json`. Bàn giao cho Claude để cân nhắc nhập thêm vào train. Giữ nguyên dataset và test đang dùng trong lượt train hiện tại.

### 2. Fine-tune model và đưa vào app

1. Dùng [YOLO11n Detect](https://docs.ultralytics.com/models/yolo11/) khởi tạo từ trọng số pretrained `yolo11n.pt`, rồi fine-tune trên dataset vừa chuẩn bị. Làm một lượt ngắn để kiểm đường dẫn, nhãn và GPU/CPU. Train chính thức với seed, phiên bản thư viện và cấu hình lưu lại. Crop theo hệ để giữ đầu nốt đủ lớn, khởi đầu với `imgsz=640` và bỏ lật ảnh vì lật làm sai bố cục bản nhạc. Chọn weights, ngưỡng confidence và cách crop bằng val.
2. Dùng hình học năm dòng kẻ để gán cao độ từ tâm đầu nốt. Với khóa Sol, dòng dưới cùng là E4 và mỗi nửa khoảng cách dòng ứng với một bậc. Sắp nốt theo hệ, ô nhịp rồi từ trái qua phải. Nếu vạch ô nhịp không rõ, báo người học rà và cho chỉnh vị trí ngắt ô. Giữ kết quả confidence thấp trong bản nháp để người học có thể sửa hoặc bỏ.
3. Thêm nút **Đọc ảnh bản nhạc**. App hiện ảnh và danh sách bản nháp với cao độ, trường độ, ô nhịp. Cho sửa, thêm, xóa nốt và xác nhận trước khi phát. Luồng ưu tiên là web app hiện tại gọi một API Python chạy local, API nạp weights đã train và trả bản nháp. Tái sử dụng cấu trúc bản nhạc hoặc bộ đọc MusicXML hiện có để nối vào **Phát**, **Tập từng nốt** và **Gợi ý**. Nếu thiếu weights hoặc ảnh lỗi, hiển thị lỗi và giữ bản đang tập.
4. Nếu có GPU, dùng cho lượt train. Nếu máy local chạy quá chậm, có thể train trên Colab rồi đem weights đã chốt về để chạy suy luận local. Audiveris có thể dùng làm baseline tùy chọn nếu muốn so sánh, với kết quả báo riêng.

### 3. Đo trên test và chốt bài nộp

- Khóa split, weights, confidence và hậu xử lý trước khi chạy test. Báo `mAP50` cho detector và **F1 của sự kiện nốt trước khi người dùng sửa** cho luồng hoàn chỉnh. Dùng ghép một-một theo vị trí đã định trên val. Chỉ tính đúng khi khớp cả cao độ và trường độ. Nốt mất tính FN, nốt thừa tính FP, cặp sai cao độ hoặc trường độ tính cả FP và FN. Mục tiêu ban đầu là F1 từ 0,85 trên ảnh in rõ trong phạm vi MVP. Ghi rõ số ảnh, số nốt và số nguồn test.
- Phân tích ít nhất ba lỗi thật nếu có đủ, có ảnh và nhãn gốc, ví dụ nhầm trắng với tròn hoặc lệch vị trí trên khuông. Nếu có dưới ba lỗi thì phân tích toàn bộ. Phân biệt metric detector với lỗi do tách khuông hoặc gán cao độ.
- Bàn giao manifest và data card, cấu hình chạy, log train, weights đã chọn, log test, ảnh lỗi và demo thật từ **tải ảnh → nhận diện → rà nốt → phát/tập**. Dùng `models/final.pt` hoặc link mở được theo [SUBMISSION](SUBMISSION.md). Đặt demo trong `docs/demo/`, bổ sung các mục liên quan trong `REPORT.md`, rồi chạy `python verify.py` và bộ test piano hiện có. [Checkpoint](CHECKPOINTS.md) · [Rubric](RUBRIC.md)
