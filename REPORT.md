# Piano Tập Nốt · Lab Day 18

## 1. Ý tưởng

Piano Tập Nốt giúp người mới học piano chuyển ảnh bản nhạc in thành đoạn nhạc có thể nghe và tập ngay trên bàn phím ảo. Người học tải ảnh, rà danh sách nốt mà app đọc được, rồi nghe ở tốc độ chậm hoặc tập từng nốt với gợi ý phím và ngón. Với bản có thông tin hợp âm, app còn vẽ bàn tay, tô ngón cần dùng và ghi tên nốt trên đầu ngón.

Mục tiêu ban đầu là **F1 ≥ 0,85 cho nốt đúng cả cao độ lẫn trường độ**, đo trên ảnh của các bài giữ riêng và trước khi người học chỉnh sửa. Phiên bản này định phạm vi ở giai điệu tay phải đơn âm, khóa Sol, trên ảnh in rõ.

## 2. Dữ liệu (data card)

Tập huấn luyện bắt đầu từ **18 bài nguồn** gồm 17 bài tập tự sinh bằng script với seed `20260412` (CC0) và ba ô nhịp 3, 9, 15 trích từ *Furusato*. Tác phẩm gốc thuộc phạm vi công cộng. Tệp MusicXML lấy từ PrettyPitch theo giấy phép MIT. Mỗi bài được dàn trang thành ba biến thể bằng Verovio 6.4.1 với phông Leipzig, Bravura và Gootville, tạo **54 trang PNG kết xuất**. Ảnh đầu vào của lần đo chính đều là ảnh kết xuất, gồm các bản sạch và các biến thể gây nhiễu. [Nguồn bản nhạc](data/SOURCES.md) · [Giấy phép MusicXML](data/LICENSES/PrettyPitch-MIT.txt) · [Giấy phép các phông](https://www.w3.org/community/music-notation/files/2019/01/W3C-MNCG-NAMM-2019.pdf#page=3)

| Tập | Bài nguồn | Crop theo hệ khuông | Hộp đầu nốt đen | Trắng | Tròn |
| --- | ---: | ---: | ---: | ---: | ---: |
| Train | 11 | 312 | 1.392 | 456 | 36 |
| Validation | 3 | 44 | 132 | 78 | 12 |
| Test | 4 | 52 | 186 | 78 | 12 |

Chia theo ID bài gốc trước khi cắt theo hệ khuông và tăng cường. Tất cả bản dàn trang và biến thể của một bài nằm trong cùng một tập. Các phép tăng cường gồm xoay nhẹ, thay tỉ lệ, mờ, nhiễu, đổi tương phản và nén JPEG. Test gồm bốn bài, mỗi bài có ba cách dàn trang và mỗi cách có bản sạch lẫn bản nhiễu. Vì vậy, **276 lượt nốt trong test là sáu lượt thể hiện của 46 nốt trên bốn bài nguồn**. [Danh sách chia tập](data/omr/split.json) · [Manifest](data/omr/manifest.csv) · [Thống kê](data/omr/stats.json)

Hộp và loại đầu nốt được sinh từ SVG, còn cao độ và trường độ được đối chiếu từng nốt với MusicXML gốc. Kiểm tra tự động trên toàn bộ 408 crop và 2.382 hộp cho 0 lỗi về vị trí hộp và mật độ mực theo các điều kiện đã đặt. Có ảnh ghép để kiểm tra trực quan. Việc rà thủ công toàn bộ hộp test chưa được ghi nhận. Thời gian gán và rà nhãn riêng chưa được ghi vào log. [Script sinh nhãn](vision/render.py) · [Kết quả kiểm nhãn](data/omr/qa.json) · [Ảnh ghép](docs/omr/overlays/)

Ảnh bản nhạc Nhật có sẵn trên mạng và các nhãn nháp do Audiveris 5.11.0 xuất được lưu riêng. Bảy ảnh đã được thử, bốn ảnh có MusicXML/MXL và hộp YOLO nháp. Phần này chưa được dùng để train hay tính metric của model trong báo cáo. [Bàn giao ảnh nguồn](data/omr_external/README.md)

## 3. Model và train

Dùng **YOLO11n Detect**, khởi tạo từ trọng số pretrained `yolo11n.pt` rồi fine-tune để tìm hộp quanh ba loại đầu nốt `filled_head`, `hollow_head`, `whole_head`. Tách theo hệ khuông và dùng ảnh vào 960 px để giữ chi tiết của đầu nốt nhỏ. Hậu xử lý dùng tâm hộp và khoảng cách giữa năm dòng kẻ để suy ra cao độ. Trong phạm vi ký hiệu đã chọn, ba loại đầu nốt tương ứng 1, 2 và 4 phách.

Lượt chính thức chạy trên Windows, GPU **GeForce GTX 1650 4 GB**, với Python 3.10.0, Ultralytics 8.4.225 và PyTorch 2.7.1+cu118. Cấu hình gồm 40 epoch, batch 2, seed 0, tắt lật và mosaic để giữ bố cục khuông. Batch 4 bị tràn VRAM ở 960 px. Lượt chính thức hoàn thành 40 epoch trong **8,815 giờ theo log**. Checkpoint tốt nhất được lưu tại `models/final.pt` (khoảng 5,5 MB). [Cấu hình train](docs/omr/train/args.yaml) · [Log từng epoch](docs/omr/train/results.csv) · [Log console](docs/omr/train/train-final.log) · [Trọng số](models/final.pt)

Tại cấu hình đã lưu, validation trên 18 trang của ba bài đạt F1 1,0000. Ngưỡng nhận diện `conf=0.25`, dung sai ghép nốt `tol=0.8` khoảng cách dòng kẻ và `imgsz=960` đã được khóa trước lượt test đầu tiên. Mã và trọng số pretrained của Ultralytics có giấy phép AGPL-3.0 theo nhà cung cấp. [Log validation](docs/omr/val-metrics.json) · [Cấu hình suy luận](models/final.json) · [Giấy phép Ultralytics](https://www.ultralytics.com/license)

## 4. Đo trung thực

Kết quả test: F1 = 0.9909

Đây là **lượt đo đầu tiên** trên 24 trang từ bốn bài, trước khi người dùng sửa bản nháp. Nốt dự đoán và nốt đáp án được ghép một-một trong cùng hệ khuông theo khoảng cách ngang tối đa 0,8 lần khoảng cách hai dòng. Một cặp chỉ tính đúng khi khớp cả cao độ và trường độ. Nốt dư tính FP, nốt thiếu tính FN, cặp sai tính cả FP và FN. Độ đúng của số ô nhịp được báo riêng trên các cặp ghép được. mAP đo detector trên 52 crop theo hệ khuông. [Mã đánh giá](vision/evaluate.py)

| Lượt đo trên cùng tập test | F1 luồng đọc ảnh | TP / FP / FN | Ô nhịp đúng | mAP50 / mAP50–95 |
| --- | ---: | ---: | ---: | ---: |
| [Lượt đầu, trước khi sửa hậu xử lý](docs/omr/test-metrics-run1-before-staff-fix.json) | **0,9909** | 271 / 0 / 5 | 90,77% | 1,0000 / 0,9717 |
| [Đo lại sau khi sửa hậu xử lý](docs/omr/test-metrics.json) | 1,0000 | 276 / 0 / 0 | 100% | 1,0000 / 0,9717 |

Lượt đầu vượt mục tiêu F1 0,85 trên tập ảnh kết xuất đã chọn. Sau lượt này, lỗi quan sát trên test được dùng để sửa bộ tách khuông và vạch ô nhịp. Hai lượt dùng cùng weights và ngưỡng. Lượt hai chỉ ghi nhận tác động của bản sửa trên chính tập ảnh đã xem. Phiên bản hiện tại chạy lại được lượt hai. Lượt đầu được lưu dưới dạng log lịch sử.

**Ba trường hợp lỗi quan sát được ở lượt đầu**

1. Trang `ex-17__v2__clean` mất nốt tròn D4. Hệ cuối chỉ có một nốt, quá ngắn so với ngưỡng chiều dài dòng kẻ của bộ tách khuông. Hộp đỏ là vị trí đáp án. Cùng vị trí đó cũng bị mất ở bản nhiễu.

   ![Nốt tròn D4 bị bỏ sót trong hệ cuối](docs/omr/errors/missed-ex-17__v2__clean.jpg)
2. Trang `furusato-bars__v0__hard0` mất ba nốt đen C5 ở hệ cuối. Ngưỡng chiều dài đã loại cả hệ trước khi đưa ảnh vào YOLO. Hai trường hợp đầu chiếm đủ năm nốt mất trong log.

   ![Ba nốt đen C5 ở khuông cuối của Furusato bị bỏ sót](docs/omr/errors/missed-furusato-bars__v0__hard0.jpg)
3. Trang `ex-01__v1__hard0` minh họa cán nốt F4 bị nhận là vạch ô nhịp, đánh dấu tím. Lỗi này làm lệch số ô nhịp của các nốt phía sau. Toàn bộ lượt đầu có 25 trên 271 cặp ghép mang số ô nhịp sai.

   ![Cán nốt F4 bị nhận nhầm thành vạch ô nhịp](docs/omr/errors/measure-stem-as-barline.jpg)

## 5. App

Trong **Đọc bản nhạc từ ảnh**, người dùng chọn PNG hoặc JPG. App tách hệ khuông, chạy YOLO và hiển thị hộp đầu nốt trên ảnh cùng bản nháp có cao độ, trường độ và số ô nhịp. Người dùng có thể đánh dấu giữ hoặc bỏ, thêm nốt, chỉnh nhịp và tempo rồi xác nhận. Bản nháp đã xác nhận có thể phát ở tốc độ chậm hoặc dùng để tập từng nốt và xem phím, ngón gợi ý. Máy chủ chỉ lắng nghe trên máy local và xử lý ảnh tải lên trong bộ nhớ.

Demo: [Tải ảnh Furusato và rà chín nốt](docs/demo/omr-1-doc-anh-ra-nhap.jpg) · [Tập và mở gợi ý sau khi xác nhận](docs/demo/omr-2-tap-va-goi-y.jpg)

Bài Furusato trong demo không chứa thông tin hợp âm. Để xem hình bàn tay có tên nốt trên đầu ngón, mở bài MusicXML mẫu **Thế tay Đô và Sol** rồi bấm **Gợi ý**. [Hướng dẫn dùng app](app/README.md)

## 6. Thử nghiệm thêm (tuỳ chọn)

Một phép thử độ bền riêng dùng 12 trang sạch trong tập đã đo để tạo ảnh xấu hơn. Khi thu ảnh xuống 0,5 lần, F1 đạt 0,9545. Với mờ Gaussian `σ=2`, F1 giảm còn 0,5381. Kết hợp thu nhỏ, nghiêng, mờ, nhiễu và nén JPEG làm cả 12 trang thất bại ở bước tìm khuông. Đây là phép thử biến đổi trên các trang đã có. [Log thử độ bền](docs/omr/stress-metrics.json) · [Mã chạy](vision/stress.py)

## 7. Hạn chế và bước tiếp

Tập test gồm bốn bài và dùng chung một bộ dàn trang, nên kết quả chỉ phản ánh phạm vi ảnh in kết xuất. Ảnh điện thoại và ảnh scan thực tế chưa được đo độc lập bằng model này. App hiện đọc giai điệu tay phải khóa Sol với nốt đen, trắng, tròn. Dấu hóa, dấu lặng, nốt chấm dôi, nốt móc, hai khuông và hợp âm từ ảnh nằm ngoài phạm vi. Số phách mỗi ô nhịp có thể cần người dùng chỉnh. Ảnh ngoài phạm vi vẫn có thể cho bản nháp nhìn hợp lý nhưng sai nốt.

Nếu có thêm một tuần, ưu tiên rà ảnh scan thật và tạo một tập test mới theo bài nguồn, giữ kín đến khi chốt hậu xử lý. Có thể dùng các hộp Audiveris đã rà để mở rộng train, đồng thời kiểm thủ công cao độ và trường độ trước khi dùng tệp xuất làm đáp án.

## 8. Cách chạy lại

Chạy các lệnh từ gốc repo trên Windows với Python 3.10+. Microsoft Edge được dùng khi dựng lại dữ liệu ảnh. Tạo môi trường ở đường dẫn ngắn để tránh đường dẫn cài đặt PyTorch quá dài.

```powershell
$LabVenv = Join-Path $env:TEMP "ai20k-day18"
python -m venv $LabVenv
$LabPython = Join-Path $LabVenv "Scripts\python.exe"
& $LabPython -m pip install torch==2.7.1 torchvision==0.22.1 --index-url https://download.pytorch.org/whl/cu118
& $LabPython -m pip install ultralytics==8.4.225 verovio==6.4.1 numpy==2.2.6 pillow==12.3.0 opencv-python==5.1.0.95
```

**Chạy app với checkpoint đã nộp.** Mở [Piano Tập Nốt trên máy local](http://127.0.0.1:8000/) rồi thử tải [ảnh Furusato mẫu](app/samples/omr/furusato-bars-hard.jpg). Mã máy chủ nằm trong `vision/`, giao diện trong `app/`. Cấu hình suy luận đọc từ `models/final.json`.

```powershell
& $LabPython vision/server.py --port 8000 --weights models/final.pt
```

**Dựng dữ liệu, train lại và đo.** Bước `build_dataset.py` ghi lại đường dẫn trong `data/omr/dataset/data.yaml` theo checkout hiện tại. Lệnh train tải trọng số pretrained khi chưa có. Dùng tên run mới và lưu log chạy lại trong `runs/`.

```powershell
& $LabPython vision/sources.py
& $LabPython vision/render.py
& $LabPython vision/build_dataset.py
& $LabPython vision/qa_overlay.py
& $LabPython vision/train.py --name reproduce --epochs 40 --imgsz 960 --batch 2 --seed 0
& $LabPython vision/evaluate.py --weights runs/reproduce/weights/best.pt --split val --tune --imgsz 960 --out runs/reproduce/val-metrics.json
& $LabPython vision/evaluate.py --weights models/final.pt --split test --conf 0.25 --tol 0.8 --imgsz 960 --out runs/reproduce/test-final-checkpoint.json
```

Lệnh test trên dùng checkpoint đã nộp và hậu xử lý hiện tại. Để đo checkpoint vừa train, sau khi chốt trên validation, đổi `--weights` thành `runs/reproduce/weights/best.pt` và chọn tệp đầu ra riêng. [Chi tiết về dữ liệu và tái lập](docs/omr/README.md)

```powershell
& $LabPython -X utf8 -m unittest discover -s tests
node --test "tests/piano/*.test.mjs"
python -X utf8 verify.py
```
