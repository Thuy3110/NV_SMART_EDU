# CHƯƠNG 4. CÀI ĐẶT VÀ THỰC NGHIỆM HỆ THỐNG

## 4.1. Môi trường triển khai và kiến trúc hệ thống

### 4.1.1. Môi trường triển khai

NV-SMART-EDU được xây dựng theo mô hình ứng dụng web gồm giao diện người dùng, máy chủ API và cơ sở dữ liệu quan hệ. Công nghệ được sử dụng trong mã nguồn như sau:

| Thành phần | Công nghệ |
|---|---|
| Giao diện người dùng | Next.js 16.2.6, React 19.2.4, TypeScript |
| Máy chủ API | NestJS 11, Node.js, TypeScript |
| Truy cập dữ liệu | Prisma ORM 6.19.3 |
| Cơ sở dữ liệu | MySQL |
| Xử lý bảng tính | Thư viện SheetJS (`xlsx`) |

Phiên bản hệ điều hành, Node.js và MySQL phụ thuộc máy triển khai, cần ghi theo môi trường đã dùng để chạy thử đồ án (ví dụ kết quả `node -v` và phiên bản MySQL thực tế). Trong cấu hình phát triển, backend lắng nghe tại `http://localhost:3001`; địa chỉ API của frontend được cấu hình qua biến môi trường `NEXT_PUBLIC_API_URL`, mặc định là địa chỉ trên. Không đưa thông tin tài khoản hoặc mật khẩu kết nối cơ sở dữ liệu vào báo cáo.

### 4.1.2. Kiến trúc tổng thể

Người dùng thao tác trên giao diện Next.js thông qua trình duyệt. Frontend gửi yêu cầu HTTP đến các API được tổ chức theo phân hệ trong NestJS. Backend tiếp nhận yêu cầu, kiểm tra dữ liệu, thực hiện nghiệp vụ và truy vấn/cập nhật MySQL thông qua Prisma ORM. Các phân hệ chính gồm chương trình đào tạo, ngành, học phần, chuẩn đầu ra PLO/CLO, ma trận, đánh giá, khảo sát, báo cáo, thống kê và quản lý người dùng.

Luồng xử lý tổng quát:

1. Người dùng chọn chức năng và nhập hoặc tải dữ liệu lên giao diện.
2. Frontend kiểm tra định dạng cơ bản, hiển thị dữ liệu xem trước hoặc lỗi.
3. Frontend gửi yêu cầu đến API tương ứng.
4. Backend kiểm tra tính hợp lệ và quan hệ giữa các mã dữ liệu.
5. Backend đọc/ghi dữ liệu MySQL; một số nghiệp vụ nhập CTĐT và lưu đánh giá được thực hiện trong transaction.
6. API trả kết quả để giao diện cập nhật trạng thái hoặc hiển thị báo cáo.

**Hình 4.1.** Kiến trúc tổng thể của hệ thống (chèn hình từ `documents/diagrams/SYSTEM_ARCHITECTURE.drawio`).

## 4.2. Phân hệ quản lý khung CTĐT và chức năng nhập dữ liệu Excel tự động

Phân hệ CTĐT cho phép quản lý chương trình, ngành và dữ liệu liên quan gồm học phần, PLO, CLO và ma trận CLO–PLO. Người quản trị có thể tạo CTĐT bằng giao diện, tải tệp mẫu Excel, xuất dữ liệu CTĐT hiện có hoặc nhập dữ liệu từ tệp theo định dạng quy định.

Tệp nhập sử dụng các sheet dữ liệu sau:

| Sheet | Nội dung |
|---|---|
| `CTDT` | Mã, tên và mô tả chương trình |
| `NGANH` | Danh sách ngành thuộc chương trình |
| `HOCPHAN` | Học phần, tín chỉ, học kỳ và học phần thay thế |
| `PLO` | Chuẩn đầu ra chương trình, ngưỡng đạt và quan hệ PLO cha |
| `CLO` | Chuẩn đầu ra học phần và học phần tương ứng |
| `MA_TRAN_CLO_PLO` | Quan hệ CLO–PLO, mức đóng góp và phương pháp đánh giá |

Người dùng tải format hoặc sử dụng tệp Excel có cấu trúc tương ứng. Hệ thống đọc các sheet, kiểm tra sheet bắt buộc, tên và thứ tự cột, trường bắt buộc, dữ liệu trùng, miền giá trị và liên kết mã giữa chương trình, ngành, học phần, PLO, CLO và ma trận. Hệ thống cũng kiểm tra tính hợp lệ của quan hệ PLO cha–con, mức đóng góp (I/R/M hoặc 1/2/3) và phương pháp đánh giá (TT/GT). Các lỗi được hiển thị để người dùng sửa trước khi nhập; cảnh báo về sheet chưa có dữ liệu được tách riêng.

Khi người dùng xác nhận nhập, frontend chuyển dữ liệu đã phân tích đến API. Backend kiểm tra lại dữ liệu và cập nhật các bản ghi trong transaction; nếu quá trình ghi gặp lỗi, transaction không hoàn tất một phần dữ liệu. Kết quả trả về gồm mã CTĐT và số lượng ngành, học phần, PLO, CLO, ma trận đã xử lý. Những dữ liệu đã tồn tại có thể được cập nhật theo mã thay vì tạo bản sao.

Ngoài nhập Excel, màn hình quản lý còn có chức năng tạo CTĐT bằng Smart Web-Grid. Chức năng này hỗ trợ thao tác trực tiếp trên giao diện, phù hợp khi cần tạo mới hoặc chỉnh sửa dữ liệu không cần chuẩn bị tệp.

**Hình 4.2.** Màn hình danh sách CTĐT và thao tác xuất dữ liệu.  
**Hình 4.3.** Màn hình kiểm tra tệp Excel, thông báo lỗi/cảnh báo và xác nhận nhập.

## 4.3. Phân hệ quản lý ma trận chuẩn đầu ra và bộ lọc cảnh báo

Ma trận CLO–PLO biểu diễn quan hệ đóng góp giữa chuẩn đầu ra học phần (CLO) và chuẩn đầu ra chương trình (PLO). Mỗi dòng ma trận có thể gắn với một học phần, một CLO, một PLO, mức đóng góp và phương pháp đánh giá. Mức đóng góp được thể hiện theo I (Introduce), R (Reinforce), M (Mastery); phương pháp được phân loại TT (trực tiếp) hoặc GT (gián tiếp).

Người dùng có thể thêm, sửa, xóa liên kết; cập nhật mô tả CLO; tìm kiếm theo mã/tên học phần, CLO hoặc PLO; lọc theo học kỳ, PLO và phương pháp; sắp xếp theo học kỳ, PLO, phương pháp hoặc học phần. Ma trận được tải và lưu theo ngành qua API. Backend kiểm tra các CLO, PLO và học phần có thuộc ngành đang chọn hay không trước khi ghi dữ liệu.

Các cảnh báo hỗ trợ rà soát dữ liệu gồm:

- Học phần đang được sử dụng nhưng chưa liên kết đến PLO nào.
- Một học phần được liên kết với quá nhiều PLO (ngưỡng cảnh báo hiện tại là trên 5 PLO), gợi ý rà soát lại phạm vi đóng góp.
- Trong màn hình blueprint phương thức đánh giá, tổng trọng số thành phần của học phần khác 100% được đánh dấu để người dùng kiểm tra.

Các cảnh báo là công cụ hỗ trợ phát hiện bất thường trong dữ liệu, không thay thế việc chuyên gia chương trình xác nhận tính phù hợp về chuyên môn. Bộ lọc giúp khoanh vùng dữ liệu, còn thao tác lưu mới cập nhật ma trận trong cơ sở dữ liệu.

**Hình 4.4.** Màn hình chỉnh sửa ma trận CLO–PLO, bộ lọc và trạng thái cảnh báo.

## 4.4. Phân hệ giảng viên nhập điểm đánh giá trực tiếp theo CLO

Giảng viên truy cập trang làm việc riêng, chọn năm học và học phần được phân công, sau đó xem danh sách CLO của học phần. Hệ thống hỗ trợ hai cách ghi nhận kết quả:

1. **Nhập tỷ lệ đạt CLO:** giảng viên nhập trực tiếp tỷ lệ từ 0% đến 100% cho từng CLO.
2. **Nhập bảng điểm sinh viên:** giảng viên tải mẫu Excel được tạo theo học phần, điền mã sinh viên và điểm ở các cột CLO, sau đó tải tệp lên để hệ thống kiểm tra và tính tỷ lệ đạt.

Với bảng điểm theo thang 10, hệ thống tính tỷ lệ đạt của từng CLO theo công thức:

> Tỷ lệ đạt CLO (%) = (Số điểm của CLO từ 5,0 trở lên / Tổng số điểm hợp lệ của CLO) × 100

Trước khi lưu, hệ thống kiểm tra các mã CLO, mã sinh viên, miền điểm từ 0 đến 10 và dữ liệu trùng trong tệp. Khi lưu, tỷ lệ đạt CLO và các điểm sinh viên được gửi đến backend; dữ liệu được ghi nhận theo học phần và năm học, đồng thời các điểm cá nhân được cập nhật theo cặp sinh viên–học phần–CLO.

Sau khi lưu, giao diện hiển thị kết quả xử lý và cho phép tải báo cáo học phần Excel. Trong báo cáo cần phân biệt **điểm của từng sinh viên** với **tỷ lệ đạt CLO đã tổng hợp**; đây là hai loại dữ liệu khác nhau và có mục đích phân tích khác nhau.

**Hình 4.5.** Trang giảng viên chọn học phần và nhập tỷ lệ CLO.  
**Hình 4.6.** Mẫu bảng điểm theo học phần và kết quả tính tỷ lệ đạt CLO.

## 4.5. Phân hệ quản lý khảo sát phục vụ đánh giá gián tiếp

Phân hệ khảo sát hỗ trợ quản lý biểu mẫu, câu hỏi, trạng thái kích hoạt và các phản hồi thu thập được. Người quản trị có thể tạo/sửa biểu mẫu, cấu hình nội dung và thứ tự câu hỏi, bật hoặc tắt biểu mẫu. Câu hỏi có loại dữ liệu và danh sách lựa chọn phù hợp với cấu hình.

Dữ liệu phản hồi được tổng hợp theo từng biểu mẫu và câu hỏi. Màn hình báo cáo khảo sát hiện cung cấp số lượng biểu mẫu, biểu mẫu đang bật, số câu hỏi, số phản hồi; đồng thời hiển thị mã, tên, năm, trạng thái và số phản hồi của từng biểu mẫu. API báo cáo có thể tổng hợp số lượt chọn theo phương án và giá trị trung bình đối với câu trả lời dạng số.

Kết quả khảo sát là nguồn minh chứng đánh giá gián tiếp. Để kết luận về mức độ đạt PLO, cần nêu rõ cách liên hệ câu hỏi khảo sát với chuẩn đầu ra và cách diễn giải kết quả; số lượng phản hồi tự thân không đồng nghĩa với tỷ lệ đạt chuẩn.

**Hình 4.7.** Màn hình quản lý biểu mẫu khảo sát.  
**Hình 4.8.** Màn hình thống kê số lượng biểu mẫu và phản hồi.

## 4.6. Trích xuất báo cáo và minh chứng phục vụ kiểm định chất lượng

Hệ thống cung cấp các bảng tổng hợp trên giao diện và một số chức năng xuất dữ liệu Excel để hỗ trợ lưu trữ, đối chiếu và chuẩn bị minh chứng. Các tệp xuất phản ánh dữ liệu/cấu hình đang có tại thời điểm xuất. Việc xuất tệp không đồng nghĩa với chứng nhận rằng chương trình đã đáp ứng toàn bộ tiêu chí của một bộ tiêu chuẩn kiểm định.

### 4.6.1. Báo cáo ma trận theo phương thức đánh giá (AUN-QA Blueprint)

Màn hình blueprint hiển thị học phần, học kỳ, số tín chỉ và trọng số của bốn thành phần: quá trình, giữa kỳ, thực hành/đồ án và cuối kỳ. Hệ thống cộng các trọng số của từng học phần và thể hiện trạng thái đạt khi tổng bằng 100%; trường hợp khác 100% được cảnh báo. Người dùng có thể xuất bảng blueprint ra Excel để làm tài liệu rà soát.

Blueprint hiện phù hợp để trình bày cách phân bổ trọng số phương thức đánh giá ở cấp học phần. Trước khi đưa vào báo cáo, cần kiểm tra trực tiếp trên phiên bản triển khai những trọng số nào là dữ liệu thật đã được cấu hình. Trong mã nguồn hiện tại, trọng số blueprint được khởi tạo ở frontend và có giá trị mặc định phục vụ hiển thị; không nên mô tả chúng là cấu hình đã được lưu bền vững trong cơ sở dữ liệu nếu chưa bổ sung/kiểm chứng luồng lưu.

**Hình 4.9.** Màn hình AUN-QA Blueprint và cảnh báo tổng trọng số.  
**Hình 4.10.** Tệp Excel AUN-QA Blueprint được xuất từ giao diện.

### 4.6.2. Báo cáo ma trận đo lường PLO phục vụ đối chiếu ABET

Hệ thống quản lý và xuất được dữ liệu ma trận CLO–PLO, đồng thời có thể xuất danh sách PLO kèm mô tả, ngưỡng đạt và cấp độ kỳ vọng. Các thông tin này có thể dùng làm dữ liệu đầu vào để đối chiếu giữa chuẩn đầu ra chương trình, học phần, CLO và phương pháp đánh giá.

Trong phạm vi mã nguồn hiện có, chưa thấy một báo cáo xuất riêng có cấu trúc được xác định là “ABET Blueprint” và tự chứng minh việc đáp ứng tiêu chí ABET. Vì vậy, tên mục nên được hiểu là **báo cáo ma trận đo lường PLO phục vụ đối chiếu ABET**, không khẳng định đây là biểu mẫu chính thức hay kết quả kiểm định ABET. Nếu yêu cầu đồ án là báo cáo ABET độc lập, cần bổ sung cấu trúc ánh xạ tiêu chí, dữ liệu kết quả đo, ngưỡng đánh giá và chức năng xuất tương ứng.

**Hình 4.11.** Ma trận PLO–CLO hoặc danh sách PLO được xuất để đối chiếu.

### 4.6.3. Báo cáo phân bố tỷ lệ đạt PLO và kết quả chuẩn đầu ra

Màn hình phân tích kết quả tổng hợp tỷ lệ đạt theo từng PLO, trạng thái đạt/cần cải thiện/chưa đạt, mức kết quả và tỷ lệ trung bình. Dữ liệu được trình bày theo các khoảng tỷ lệ dưới 65%, từ 65% đến 74%, từ 75% đến 84% và từ 85% trở lên; người dùng có thể lọc PLO, tìm kiếm và xuất Excel. Tệp Excel hiện gồm trang chi tiết kết quả PLO và trang so sánh các ngành.

Cần phân biệt biểu đồ này với histogram điểm số thô của sinh viên. Phân bố hiện tại là phân bố **tỷ lệ đạt PLO**, không phải phân bố tần suất điểm 0–10 của từng sinh viên. Do đó, tên đề mục chính xác hơn là “Báo cáo phân bố tỷ lệ đạt PLO và tỷ lệ đạt chuẩn đầu ra”. Nếu báo cáo đồ án cần biểu đồ phổ điểm cá nhân, cần xây dựng thêm thống kê từ các bản ghi điểm sinh viên và mô tả rõ thang điểm, số lượng mẫu, quy tắc xử lý điểm thiếu.

Ngoài ra, cần kiểm tra tính nhất quán của bộ lọc năm học/học kỳ trước khi trình bày kết quả theo từng kỳ. Trong mã nguồn hiện tại, giao diện truyền các tham số lọc nhưng phần tổng hợp backend chưa phân tách đầy đủ dữ liệu điểm theo các tham số này; giá trị học kỳ 1 và học kỳ 2 trong kết quả cũng đang lấy cùng một tỷ lệ tổng hợp. Vì vậy, không nên diễn giải đây là so sánh độc lập giữa hai học kỳ nếu chưa hoàn thiện hoặc kiểm chứng lại thuật toán.

**Hình 4.12.** Màn hình phân tích tỷ lệ đạt PLO và phân bố mức kết quả.  
**Hình 4.13.** Tệp Excel phân tích kết quả PLO và so sánh ngành.

## 4.7. Kịch bản thực nghiệm và kiểm thử

Thực nghiệm cần được tiến hành trên môi trường đã nêu tại mục 4.1, với dữ liệu thử nghiệm có mã ngành, học phần, CLO, PLO, sinh viên và năm học nhất quán. Không sử dụng dữ liệu cá nhân thật trong hình ảnh minh họa nếu chưa được phép. Ghi rõ phiên bản triển khai, ngày chạy và cấu hình dữ liệu để kết quả có thể tái lập.

| Mã | Kịch bản | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|
| TN-01 | Nhập CTĐT bằng tệp Excel đúng định dạng và các mã liên kết hợp lệ | Hệ thống chấp nhận tệp, cập nhật dữ liệu và trả số lượng bản ghi | Bổ sung sau khi chạy |
| TN-02 | Nhập tệp thiếu sheet/cột bắt buộc hoặc có mã liên kết sai | Hiển thị lỗi cụ thể và không ghi dữ liệu không hợp lệ | Bổ sung sau khi chạy |
| TN-03 | Mở, lọc và lưu ma trận CLO–PLO của một ngành | Hiển thị đúng dữ liệu; bộ lọc thu hẹp kết quả; lưu xong tải lại vẫn còn thay đổi | Bổ sung sau khi chạy |
| TN-04 | Nhập tỷ lệ đạt CLO nằm trong khoảng 0–100% | Lưu thành công theo học phần và năm học | Bổ sung sau khi chạy |
| TN-05 | Nhập bảng điểm có điểm hợp lệ, điểm ngoài thang hoặc mã sinh viên không tồn tại | Tính tỷ lệ từ dữ liệu hợp lệ; từ chối hoặc báo lỗi với dữ liệu không hợp lệ | Bổ sung sau khi chạy |
| TN-06 | Tạo/đọc báo cáo khảo sát có phản hồi | Số biểu mẫu, câu hỏi và phản hồi khớp dữ liệu thử nghiệm | Bổ sung sau khi chạy |
| TN-07 | Xuất blueprint và báo cáo phân tích PLO ra Excel | Tệp mở được, có các sheet/cột dự kiến và số liệu khớp màn hình | Bổ sung sau khi chạy |
| TN-08 | Phân tích dữ liệu khi thay đổi ngành, năm học và học kỳ | Kết quả thay đổi đúng theo phạm vi lọc được chọn | Bổ sung sau khi xác nhận bộ lọc backend |

Khi trình bày kết quả, nên chèn ảnh chụp màn hình ở các bước quan trọng, đính kèm một tệp Excel mẫu đã ẩn thông tin cá nhân và ghi rõ số dòng dữ liệu thử. Không ghi “đạt” hoặc đưa số liệu minh họa như kết quả thực nghiệm nếu chưa chạy kiểm thử.

## 4.8. Đánh giá kết quả và giới hạn

Các chức năng đã triển khai tạo được luồng quản lý dữ liệu từ CTĐT, chuẩn đầu ra và ma trận đến đánh giá CLO, khảo sát và tổng hợp kết quả PLO. Việc kiểm tra dữ liệu Excel ở giao diện kết hợp với kiểm tra quan hệ dữ liệu ở backend giúp phát hiện nhiều lỗi trước khi sử dụng dữ liệu cho phân tích. Chức năng xuất Excel hỗ trợ lưu trữ và phục vụ rà soát ngoài hệ thống.

Các giới hạn cần nêu trung thực trong báo cáo:

1. Blueprint trọng số AUN-QA đang hiển thị/xuất ở frontend; cần xác nhận hoặc bổ sung lưu cấu hình bền vững trước khi mô tả là chức năng cấu hình hoàn chỉnh.
2. Đầu ra ABET hiện là dữ liệu PLO/ma trận phục vụ đối chiếu, chưa phải báo cáo chứng nhận hoặc blueprint ABET độc lập.
3. Báo cáo “phổ điểm” hiện phản ánh phân bố tỷ lệ đạt PLO; thống kê histogram điểm cá nhân là phạm vi cần bổ sung nếu đồ án yêu cầu.
4. Cần hoàn thiện và kiểm thử lọc theo năm học/học kỳ trong phân tích, tránh sử dụng cùng một tỷ lệ cho cả hai học kỳ.
5. Định dạng CTĐT cần được kiểm tra thống nhất giới hạn học kỳ giữa phần kiểm tra trên giao diện và backend trước khi phát hành mẫu chính thức.

Từ các kết quả trên, hệ thống đáp ứng luồng nghiệp vụ cốt lõi phục vụ quản lý và đánh giá chuẩn đầu ra trong phạm vi đã triển khai. Các minh chứng kiểm định được tạo ra có vai trò hỗ trợ tổng hợp và rà soát; kết luận đáp ứng tiêu chuẩn vẫn cần chuyên gia phụ trách chương trình xác nhận dựa trên dữ liệu, quy trình và yêu cầu kiểm định áp dụng.
