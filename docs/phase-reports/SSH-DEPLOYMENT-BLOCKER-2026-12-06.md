# Báo cáo sự cố: Chưa kết nối SSH để phát hành

**Ngày ghi nhận:** 06/12/2026  
**Dự án:** Smart AI Helpdesk 2.0  
**Phạm vi:** Kết nối Azure VM để phát hành bản code đã nghiệm thu tại localhost.

## Tóm tắt

Lệnh kiểm tra kết nối TCP tới cổng SSH 22 của Azure VM thất bại với kết quả `False`; lần thử trước cũng bị timeout. Vì chưa thể vào VM, bản code mới chưa được staging hoặc phát hành. Chưa có thay đổi nào trên production.

## Bằng chứng đã xác nhận

- Ảnh Azure Portal cho thấy Network Security Group `sihdesk-vm-nsg` đang gắn với network interface của VM. Có inbound rule `default-allow-ssh`: TCP/22, Allow, giới hạn nguồn ở một IPv4 `/32`.
- Kết quả kiểm tra từ môi trường làm việc: TCP tới địa chỉ public của VM ở cổng 22 không kết nối được.
- Kết quả `ipconfig` người dùng gửi có IPv4 `192.168.1.2` trên Ethernet và `26.68.8.107` trên adapter Radmin VPN. Đây là địa chỉ nội bộ/overlay, không đủ để xác định IPv4 public mà Azure nhìn thấy.
- Bộ kiểm thử localhost vừa chạy đạt: backend/API 136/136, frontend 125/125, production browser 13/13; production build thành công với heap 768 MB. Build còn cảnh báo bundle lớn, đã ghi trong IMPLEMENTATION_STATUS.md.
- Repo còn 262 đường dẫn thay đổi. Workflow GitHub hiện có là CI, không tự phát hành. Công cụ Azure không có trong phiên này; WSL chưa được cài.

## Chưa xác định

Chưa biết rule `/32` hiện tại có khớp IPv4 public hiện thời hay không. Cũng chưa kiểm tra được trạng thái dịch vụ SSH (`sshd`), firewall bên trong VM, hay các rule bảo mật hiệu lực. Vì vậy chưa thể kết luận lỗi nằm ở NSG, IP nguồn, đường mạng hay cấu hình trong VM.

Địa chỉ đầy đủ trong ảnh, email tài khoản, subscription ID và các địa chỉ IP cá nhân được lược khỏi báo cáo.

## Ảnh hưởng

- Release 2.0 lên website đang bị chặn ở bước truy cập và staging máy chủ.
- Chưa có code, migration, cấu hình hoặc dữ liệu production nào bị thay đổi.
- Vấn đề quota hosting là hạng mục riêng, chưa được xử lý trong sự cố này.

## Hướng xử lý an toàn

1. Trên chính máy tính dùng để kết nối, xác định IPv4 public hiện thời; không dùng IPv4 LAN hoặc Radmin VPN từ `ipconfig` làm nguồn Internet.
2. So sánh IPv4 đó với nguồn `/32` trên rule `default-allow-ssh`. Nếu khác, cập nhật rule chỉ cho phép IPv4 public hiện thời với hậu tố `/32`; không đặt Source là Any hoặc `0.0.0.0/0`.
3. Thử lại TCP/22. Nếu nguồn đã khớp mà vẫn timeout, dùng Azure Portal Run command để kiểm tra chỉ đọc: trạng thái dịch vụ SSH, trạng thái UFW và listener cổng 22. Không gửi private key, password hoặc token.
4. Sau khi SSH hoạt động, xác minh đúng VM, release hiện tại, readiness và danh tính/schema production. Tạo candidate Linux-compatible và staging trước khi kích hoạt.
5. Production migration hiện chưa được xác minh. Trước mọi ghi schema, đọc chính xác danh sách migration đang chờ và duyệt đúng tập migration; không suy ra từ tài liệu lịch sử.
6. Sau khi phát hành và kiểm tra smoke test, gỡ rule SSH tạm nếu không còn cần.

## Trạng thái

**BLOCKED — chờ xác minh IP nguồn/kết nối SSH hoặc kiểm tra VM qua Run command.**  
**Production:** không thay đổi.  
**Release:** chưa staging, chưa kích hoạt.

Tham chiếu checkpoint: `docs/IMPLEMENTATION_STATUS.md` và `docs/HANDOFF.md`.
