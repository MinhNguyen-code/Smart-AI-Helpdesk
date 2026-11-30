# Smart IT Helpdesk — tiếp tục MVP và thiết kế phân tuyến/AI (19/11/2026)

**Verdict tổng thể: PARTIAL.** Ứng dụng đã có mã cho ticket, ưu tiên P1–P4, SLA, phân công agent, comments/attachments, notifications, Rules/SLA CRUD và Analytics. Checkpoint này sửa một false positive cụ thể của rule engine và lập kế hoạch phân tuyến theo đơn vị/AI; **chưa triển khai** routing theo đơn vị hoặc LLM. Không có bằng chứng mới để tuyên bố nghiệm thu Google ba vai trò, SMTP thật hoặc 99% uptime.

## 1. Trạng thái nguồn và thay đổi thực tế

- Git local: branch `fix/security-ci-hardening`, HEAD `829e762`. [PR #2](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/pull/2) được kiểm tra qua GitHub API trong lượt này: `open`, `merged=false`, head vẫn `829e762`. Working tree đã có nhiều thay đổi tracked/untracked từ trước; **không commit, push, merge, stash hoặc ghi đè**.
- `server/src/modules/ticketPolicy.js`: hotfix v1 bỏ khớp rule khi từ khóa ngay sau `không bị`, `không còn`, `đã hết`, `chưa` trong cùng mệnh đề. Vẫn nhận khớp thật ở mệnh đề/câu tiếp theo, vẫn giữ override `organization`→P1 và hợp đồng `{priority,evidence,reason}`. Tiền xử lý hai trường/mệnh đề một lần để tránh chi phí theo số rule. Đây không phải alias/fuzzy/evidence v2.
- `server/tests/unit/ticketPolicy.test.js`: test phủ định trực tiếp, keyword có chữ `không` bên trong, sự cố thật xuất hiện sau phủ định và impact toàn tổ chức.
- `server/scripts/benchmarkTriageScale.js`: fixture tổng hợp 500 rule, mô tả 20.009 ký tự, 20 warmup + 100 lượt; chỉ đo `classifyPriority()` trong Node.
- `docs/TICKET_ROUTING_AI_ROADMAP.md`: thiết kế đơn vị chịu trách nhiệm chính, queue khi tuyến mơ hồ, audit/RBAC, nhiệm vụ con khi nhiều đơn vị, lộ trình AI theo giai đoạn và tiêu chí nghiệm thu. Chưa có migration/API/runtime routing từ tài liệu này.
- `docs/AUTO_TRIAGE_V2_SPEC.md` và `docs/AUTO_TRIAGE_TEST_MATRIX.md`: thêm ghi chú để baseline trước hotfix không bị hiểu là kết quả v2 hiện hành.
- `README.md`: đồng bộ timezone mặc định của availability monitor với `server/scripts/businessHours.js`, `.env.example`, `Codex.md` và `docs/TEST_PLAN.md`: `Asia/Ho_Chi_Minh`. Báo cáo 17/11 ghi `Asia/Bangkok` là mô tả lịch sử không còn khớp cấu hình code; hai tên cùng UTC+07 nhưng cần một nhãn lịch duy nhất để monitor nhận mẫu tương thích. Khung 08:00–17:00 vẫn chờ xác nhận nghiệp vụ.
- `Diagrams/` gồm 5 file và `Wireframe/` gồm 7 ảnh JPG; `git diff --name-status -- Diagrams Wireframe` rỗng. Không sửa nguồn thiết kế.

## 2. Bằng chứng chạy trong checkpoint này

| Lệnh | Kết quả | Phạm vi |
| --- | --- | --- |
| `node --test server/tests/unit/ticketPolicy.test.js` | exit 0, 6 pass / 0 fail | Logic rule/SLA thuần hàm. |
| `$env:NODE_ENV='test'; npm.cmd test` trong sandbox | exit 1, 22 pass / 9 fail; 9 API test gặp `connect EACCES 127.0.0.1` | Hạn chế loopback của sandbox, không phải assertion ứng dụng; kết quả này vẫn được ghi nhận. |
| Cùng `npm.cmd test` với quyền loopback | exit 0, 31 pass / 0 fail | Unit và API/Supertest. Không chứng minh Google OIDC thật hoặc MySQL end-to-end. |
| `npm.cmd run test:frontend` | exit 0, 4 file / 8 test pass | Vitest/RTL. |
| `npm.cmd run build` | exit 0, Vite 7.3.8, 2.041 module | Còn cảnh báo chunk `TicketProgress` 523,78 kB minified. |
| `node server/scripts/benchmarkTriageScale.js` | exit 0, p50 4,91 ms; p95 5,36 ms; p99 5,54 ms | 500 rule/20.009 ký tự, 100 lượt sau 20 warmup, Node v24.20.0. Fixture tổng hợp, không gồm HTTP/MySQL/tải đồng thời. |
| `git diff --check` | exit 0 | Có cảnh báo Git LF→CRLF ở các file sửa từ trước; không có whitespace error. |
| `npm.cmd audit --audit-level=high` | Sandbox ban đầu lỗi DNS `ENOTFOUND`; chạy lại với quyền mạng exit 0, `found 0 vulnerabilities` | Advisory tại thời điểm kiểm tra, không cài/cập nhật package. |
| `npm.cmd run report:availability` | exit 0; 61 mẫu, 59 hợp lệ, 0 ngày/phút làm việc; `NOT_VERIFIED` | Mặc định Mon–Fri 08:00–17:00 `Asia/Ho_Chi_Minh`; cần ≥10 ngày và ≥95% độ phủ phút. |

Không chạy migration, seed, MySQL integration, benchmark API có ghi ticket, browser Google, SMTP delivery hoặc availability observation trong checkpoint này. Báo cáo 17/11 ghi các phép thử lịch sử, **không** được tính lại thành kết quả hôm nay. Không sửa database hay bí mật.

## 3. Khoảng trống nghiệm thu MVP

| Hạng mục | Tình trạng đến checkpoint này |
| --- | --- |
| Ticket, trạng thái, ảnh, comments, assignment, Rules, SLA, notifications, Analytics | Có route/service/UI tương ứng; test hiện tại PASS ở phạm vi ghi trên. Full MySQL/browser E2E chưa chạy lại hôm nay. |
| Google OIDC ba vai trò trên browser thật | IT_AGENT có bằng chứng lịch sử; ADMIN/END_USER và account không được duyệt chưa xác minh ở phiên mới. **PARTIAL / NOT VERIFIED**. |
| SMTP ngoài ứng dụng | Outbox/worker có mã và test lịch sử bằng sender giả lập; chưa có provider/recipient thử được duyệt. **BLOCKED** cho delivery thật. |
| Auto-triage ≤500 ms | Hotfix v1 đạt p95 5,36 ms với fixture 500 rule/20 KB **trong tiến trình**. HTTP/MySQL/concurrency và độ chính xác ngữ nghĩa còn **NOT VERIFIED**. |
| Uptime ≥99% giờ làm việc | Lịch mặc định theo code là Mon–Fri 08:00–17:00 `Asia/Ho_Chi_Minh`, chưa được chủ dự án xác nhận. Báo cáo hiện có 0 phút làm việc đủ điều kiện; **NOT VERIFIED**. |
| Phân tuyến theo đơn vị và AI/LLM | Chỉ có kế hoạch, chưa có schema, API, mô hình hay provider được triển khai; **NOT IMPLEMENTED**. |

## 4. Thứ tự tiếp theo

1. Chủ dự án review/merge PR #2 như đã chọn; trước khi chuyển branch, kiểm kê và bảo toàn working tree chưa commit. Hotfix ở đây **chưa nằm trên PR remote**.
2. Bốn nhóm và ánh xạ category ban đầu đã được chủ dự án xác nhận trong phần bổ sung dưới đây. Còn cần chốt quyền agent xem queue, ai được chuyển tuyến và thành viên/ca trực. Review migration mới trên schema project-owned, kiểm tra dữ liệu/index và quyền DB trước mọi write. Xây routing xác định được + audit + hàng chờ mơ hồ, rồi test RBAC/IDOR/concurrency/restart.
3. Hoàn thiện engine v2 theo đặc tả riêng, dùng tập ca tiếng Việt để đo false positive/negative. Sau đó so baseline routing với gợi ý LLM trên dữ liệu tổng hợp. Provider thật, dữ liệu ticket thật, chi phí và chính sách lưu giữ cần quyết định riêng.
4. Nghiệm thu Google ADMIN/END_USER bằng phiên tương tác được chủ dự án mở; SMTP bằng provider và recipient được duyệt; theo dõi availability qua kỳ quan sát. Không dùng fixture browser để thay kết quả OAuth thật.

Chi tiết thiết kế và tiêu chí nghiệm thu: [TICKET_ROUTING_AI_ROADMAP.md](../TICKET_ROUTING_AI_ROADMAP.md). Tài liệu này là đề xuất; không phải mô tả tính năng đã chạy.

## Bổ sung: xác nhận nhóm phụ trách và danh mục hiện có

Chủ dự án xác nhận dùng bốn nhóm ban đầu: `NETWORK` (Network), `APPLICATION_LMS` (Application/LMS), `HARDWARE_ONSITE` (Hardware/Onsite), `ACCOUNT_ACCESS` (Account/Access). Tên/mã và ánh xạ đề xuất đã ghi ở kế hoạch trên. Đây là quyết định về danh mục thiết kế, **không phải phê duyệt migration/seed**.

Truy vấn Knex chỉ đọc đã chạy sau `validateDatabaseConfig()` và `assertIdentity()` với `SELECT DATABASE(), CURRENT_USER()` rồi `SELECT name, is_active FROM categories ORDER BY name` trên hai schema `smart_it_helpdesk_new_dev` và `smart_it_helpdesk_new_test`. Cả hai có bốn category active: `Mạng & Kết nối`, `Phần cứng & Thiết bị`, `Phần mềm & Hệ thống LMS`, `Tài khoản & Quyền truy cập`. Không ghi hoặc in secret, không truy cập schema lịch sử. Lần đầu sandbox trả `EACCES 127.0.0.1:3306`; chạy lại với quyền loopback exit 0. Các test và số đo ở Mục 2 thuộc lượt trước, không được chạy lại trong phần bổ sung này.
