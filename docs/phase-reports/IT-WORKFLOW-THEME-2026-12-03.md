# Quy trình xử lý IT và theme toàn website — 03/12/2026

## Bài toán thực tế

Trước tiết học, 20 máy tại phòng B302 không vào được LMS qua Wi-Fi. Chỉ nhận ticket rồi nhắn tin không đủ để biết IT đã kiểm tra gì, thay đổi gì và dựa vào đâu để bàn giao. Bản nâng cấp bổ sung hồ sơ công việc ngay trong ticket, dùng chung hệ thống phân tuyến, quyền truy cập, SLA và vòng đời hiện có.

Tình huống B302 là **dữ liệu nghiệm thu giả trên máy**, không phải sự cố hoặc kết quả sửa thiết bị thật. Không seed tình huống này vào production.

## IT làm gì sau khi nhận ticket?

1. Xác nhận tiếp nhận để ghi ACK, sau đó bắt đầu xử lý.
2. Chọn quy trình Mạng/Wi-Fi, Thiết bị, Ứng dụng/LMS, Tài khoản hoặc quy trình IT chung. Các checklist bắt đầu ở trạng thái chưa thực hiện.
3. Ghi vị trí, thiết bị, phạm vi ảnh hưởng, kết quả kiểm tra ban đầu và nguyên nhân hoặc điều chưa xác định. Có thể lưu từng phần.
4. Ghi cách khắc phục đã thực hiện, việc cần phối hợp và nhật ký công việc nội bộ. Các nhiệm vụ phối hợp đa đơn vị có sẵn vẫn dùng riêng theo quyền hiện hành.
5. Khi thiếu thông tin, yêu cầu người gửi bổ sung; SLA và quyền cập nhật tiếp tục theo vòng đời hiện có. Tiếp tục xử lý sau khi có thông tin.
6. Kiểm chứng lại chức năng bị lỗi và ghi kết quả. Bước kiểm chứng bắt buộc phải hoàn thành; bước không áp dụng phải có lý do.
7. Soạn nội dung bàn giao. Lưu hồ sơ chưa gửi nội dung này ra ngoài; khi ghi nhận đã xử lý, kỹ thuật viên xác nhận rõ nội dung phản hồi công khai.
8. Người gửi xem tiến độ và kết quả bàn giao, thử lại rồi xác nhận đóng hoặc mở lại ticket. Mở lại giữ chẩn đoán/lịch sử nhưng xóa kết quả kiểm chứng hiện tại và yêu cầu kiểm chứng mới.

Đây là quy trình ghi nhận công việc. Website không tự kiểm tra cáp, chạy lệnh trên máy người dùng, sửa cấu hình mạng hay chứng nhận bằng chứng vật lý thay kỹ thuật viên.

## Dữ liệu và quyền

- Migration `20261203000015_add_ticket_work_records.js` bổ sung `tickets.work_plan_required`, `ticket_work_records` và nhật ký nối tiếp `ticket_work_entries`. Không đổi/xóa dữ liệu cũ, không seed demo, không chạy migration down.
- Ticket đã tồn tại có `work_plan_required=false`. Ticket được tạo qua API sau khi kích hoạt bản mới có cờ `true` và phải hoàn tất hồ sơ trước khi ghi nhận đã xử lý. Ticket cũ đã tự lập hồ sơ cũng phải hoàn tất hồ sơ đó trước bàn giao.
- Hồ sơ nội bộ chỉ dành cho Admin hoặc IT đang phụ trách. Thành viên cùng đội không tự có quyền đọc chẩn đoán/nhật ký. Khi đổi người phụ trách, người cũ mất quyền này.
- Admin cập nhật thay người phụ trách phải nêu lý do và có audit. Mỗi lần ghi xác minh lại tài khoản/role đang hoạt động từ database.
- Người gửi và các bên chỉ được phép xem ticket nhận tiến độ tổng hợp cùng bản bàn giao đã công bố. API không gửi bản nháp, checklist chi tiết hay nhật ký nội bộ cho họ.
- Ghi nhận đồng thời dùng khóa ticket cha và hai phiên bản ticket/hồ sơ; bản cũ bị từ chối thay vì ghi đè. Nhật ký có mã chống gửi trùng; không có API sửa/xóa nhật ký.
- Các API mới dùng session, quyền ticket, kiểm tra Origin/CSRF và bộ lọc dữ liệu nhạy cảm hiện hành. Không thêm quyền truy cập hệ thống hoặc cổng public.

API: `GET/PUT /api/v1/tickets/:id/work`, `POST /api/v1/tickets/:id/work/entries`. Nhật ký trả tối đa 20 mục, phân trang bằng `before_id`; không thêm polling.

## Theme và giao diện

- Một lựa chọn Light/Dark cho toàn website, mặc định sáng, lưu trong `sihdesk.theme`, đồng bộ giữa các tab. Không dùng lựa chọn theme riêng của chat nữa.
- Nút đổi theme có ở thanh đầu trang và trang đăng nhập; có trên điện thoại. Script khởi tạo cùng nguồn áp dụng lựa chọn trước khi React hiển thị.
- Sidebar, header, portal, ticket, bảng, Kanban, modal, chat, trợ lý, báo cáo, biểu đồ, trang thông tin và đăng nhập dùng cùng các biến màu.
- Giữ bố cục và màu xanh BTEC. Không thêm chuyển động trang trí; các vùng hồ sơ đổi bước trực tiếp. Tôn trọng các quy tắc giảm chuyển động có sẵn.
- Mã dài được rút gọn trong tiêu đề; mã đầy đủ còn trong thông tin ticket. Sửa lỗi tiêu đề đẩy nút đóng ra ngoài màn hình nhỏ; ba nút bước có vùng chạm 42 px và có lối đến hồ sơ nhanh trên điện thoại.
- Màu SLA phản ánh hạn thực tế thay vì dùng P1 làm màu quá hạn. Biểu đồ ưu tiên ánh xạ theo P1–P4 kể cả khi dữ liệu thiếu một mức; số phần trăm tuân thủ không tự mang màu thành công.
- Sửa đồng bộ thẻ/bộ đếm tổng quan ngay sau thay đổi vòng đời, tránh phải tải lại trang. Nhãn chờ phản hồi phân biệt kỹ thuật viên và người gửi.

## Kiểm chứng

| Kiểm tra | Kết quả |
|---|---|
| Backend unit/API `npm test` | 91 PASS |
| Frontend `npm run test:frontend -- --maxWorkers=1` | 46 PASS |
| MySQL riêng, toàn bộ integration | 49 PASS, 3 SKIP có điều kiện, 0 lỗi |
| MySQL hồ sơ IT riêng | 12 PASS, có kiểm tra mất quyền và cập nhật đồng thời |
| Build Vite | PASS; cảnh báo kích thước chunk có sẵn vẫn còn |
| Edge trên bản build, session/quyền/API/MySQL thật với tài khoản giả | PASS các bước bên dưới |

Một lượt frontend chạy song song với build bị quá thời gian tìm danh mục ở kiểm thử tạo ticket. Chạy lại toàn bộ với một worker đạt 46/46; không nới timeout hoặc bỏ assertion.

MySQL nghiệm thu được xác minh theo schema `smart_it_helpdesk_new_test`, tài khoản riêng, cổng 13307 và datadir dưới `work/production-improvements/`. Không chạy vào development hay production. Ba kiểm thử có điều kiện của bộ hồi quy được giữ nguyên, không đặt CI hoặc bỏ guard để ép chạy.

Luồng Edge đã thực hiện: người gửi tạo B302 → tự giao đúng kỹ thuật viên giả → ACK/start → lưu chẩn đoán từng phần → tải lại đọc được dữ liệu → lưu khắc phục/kiểm chứng và nhật ký → bàn giao công khai → người gửi không thấy dấu nội bộ → mở lại và kiểm chứng bị đặt lại → yêu cầu bổ sung/tiếp tục → kiểm chứng mới/bàn giao → người gửi xác nhận đóng. Tổng quan đã cập nhật ngay sau các thao tác cuối. Lưu lỗi đã giữ nguyên bản nháp; CSRF bị từ chối ở lần nối giao diện đầu đã được sửa và thêm kiểm tra header trong test.

Kiểm tra thực tế desktop khoảng 1874×986/1034, điện thoại 390×844 và bố cục đăng nhập tablet 768×1024. Điện thoại: dialog có clientWidth và scrollWidth cùng 349 px, không tràn ngang. Đây không phải chứng nhận toàn bộ thiết bị/trình duyệt hoặc kiểm thử đăng nhập Google thật mới.

Rà soát độc lập theo hai ngữ cảnh mới: `it_work_visual_review` và `it_work_ux_review`. Đã sửa các vấn đề quan sát được về màu SLA/biểu đồ, mã dài, vùng chạm và tổng quan cũ. Ảnh full-page tạo lệch vị trí tạm thời khi chụp; DOM bình thường main/sidebar cùng ranh x=256. Đã thay bằng ảnh viewport đã kiểm tra, không sửa bố cục ứng dụng chỉ theo ảnh bị lệch. Không chấm điểm vì đây là mở rộng giao diện hiện có.

Ảnh kiểm chứng: [thư mục](../screenshots/it-workflow-theme/). Nhật ký test và bằng chứng UX chi tiết ở `work/production-improvements/`, không đưa vào runtime hoặc GitHub.

## Trạng thái triển khai và giới hạn

Code mới là bản ứng viên. **Migration 015 và theme/hồ sơ IT chưa được kích hoạt trên production ở thời điểm viết báo cáo.** Quyền đã duyệt trước chỉ bao gồm migration 012–014; cần chủ dự án duyệt rõ backup, migration 015 và kích hoạt bản mới.

Production trước đợt này đang dùng release `f8074266128f-improvements-20261202T203311Z` và 14 migration theo lần kiểm chứng trước. Bốn đội chuyên môn đã có cấu hình; thành viên do chủ dự án tự chỉ định, đợt này không đổi membership/role hay phân lại ticket cũ. Cần kiểm tra lại trạng thái thực tế trước lần kích hoạt tiếp theo.

Không commit/push, không sao chép `.env`/key, không tăng VM hoặc thêm dịch vụ Azure. Giới hạn Gemini vùng/provider và SMTP chưa cấu hình từ đợt triển khai trước không được coi là đã giải quyết bởi thay đổi hồ sơ/theme.

Khi duyệt: xác minh backup mới → đối chiếu chỉ còn migration 015 → migrate bằng tài khoản migration riêng → đổi cả backend/frontend → restart → HTTPS/ready/API/session/CSRF → nghiệm thu người dùng thật. Không kích hoạt frontend mới riêng lẻ trên backend cũ. Khi phục hồi code cũ, giữ schema và nhật ký; không tự khôi phục SQL hoặc migration down.
