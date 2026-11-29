# Cách engine ra quyết định

## Chấm điểm

Endpoint `/api/players/{id}/score` trả điểm, loại vị trí, độ phủ dữ liệu và những chỉ số đóng góp cao nhất. Các chỉ số gốc được đưa về 0–1 với mốc ứng dụng 140. Kỹ thuật và chân không thuận dùng thang 5. Nếu một chỉ số bị thiếu, engine chia lại tổng trọng số còn dữ liệu. Thẻ đá vị trí phụ, gần hoặc không phù hợp nhận mức trừ khác nhau. Thủ môn cần được đánh giá đúng nhóm.

Điểm đội hình dùng trọng số chất lượng cầu thủ 30%, tương thích chiến thuật 20%, cân bằng 20%, phối hợp tuyến 15%, meta 10% và Team Color 5%. Chất lượng cầu thủ được tính trên 11 vị trí nên đội thiếu người giảm điểm. Team Color tính riêng số thẻ đủ điều kiện. Chỉ số cầu thủ gốc chưa bao gồm thưởng Team Color. Khi thiếu meta hoặc chưa chọn Team Color, engine chia lại trọng số của các thành phần còn dữ liệu. Quản trị viên chỉnh được trọng số từng vị trí trong mỗi chế độ.

## Tìm đội hình

MILP chọn mỗi vị trí một thẻ, một thẻ cho mỗi danh tính cầu thủ và đúng một thủ môn. Mỗi phương án được kiểm tra lại lương, BP, khóa vị trí và ngưỡng Team Color trước khi trả ra. Thẻ chưa có giá được bỏ khỏi tập lựa chọn khi có ràng buộc BP. Mỗi sơ đồ có giới hạn thời gian tìm ứng viên. Sau khi có một đội hợp lệ, engine thử cấu hình đội, vai trò và đề xuất HLV dựa trên danh mục. Điểm dùng để xếp hạng tối đa năm phương án đã tìm được.

## Dữ liệu và thực nghiệm

- Điểm, tham số mô phỏng, cầu thủ và HLV demo là dữ liệu thử nghiệm. Tên tùy chọn có nguồn thì mở từ trang Chiến thuật hoặc Meta Center.
- Meta chỉ dùng dữ liệu admin đánh dấu `verified`, với tối thiểu 30 trận, cùng chế độ và phiên bản. Engine lấy nhóm gần nhất theo ngày, nguồn và rank. Điểm meta đo độ phổ biến trong tập đó.
- A/B ghép theo tên bài thử, chế độ, gameplay và rank. Sơ đồ khác nhau và mẫu ít được hiển thị dưới dạng cảnh báo. Tỷ lệ thắng trên dashboard lấy từ các trận đã ghi.
- Nếu cấu hình OpenAI, phần chọn trọng tâm chỉ nhận một giá trị có cấu trúc. Nhận diện ảnh trả tên/mùa/vị trí đọc được và các thẻ khớp trong cơ sở dữ liệu để người dùng xác nhận. Mô hình không cung cấp giá BP hoặc thông số mới cho engine.
