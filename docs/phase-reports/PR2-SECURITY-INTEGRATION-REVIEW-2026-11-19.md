# PR #2 — Rà soát bảo mật và kiểm thử MySQL trước tích hợp

Ngày kiểm tra: 19/11/2026. Workspace: `D:\Smart IT Helpdesk`.

## Phạm vi và trạng thái Git

- [PR #2](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/pull/2) còn **open**, `merged=false`, `mergeable=true` khi kiểm tra. Head local và PR cùng commit `829e762ba5714755d9f3e612e53302ee760382b7`, base `origin/main` ở `396ffa79e48e6d968457a3549d9097fb1f372265`.
- Diff PR gồm 16 file, 325 dòng thêm và 45 dòng xóa. GitHub Actions báo `completed/success` cho commit head; workflow chỉ chạy backend unit/API, frontend, build và audit, **không chạy MySQL integration**.
- Working tree trước phép kiểm mới có 13 file tracked sửa dở và 67 file untracked. Sau khi thêm test và báo cáo review: 13 tracked sửa dở và 69 untracked, tổng 82 đường dẫn theo `git status --porcelain -uall`. Không stash, checkout, reset, commit, push hoặc merge. 264 file đang được Git theo dõi.
- Giao nhau giữa đường dẫn tracked sửa dở và diff PR chỉ có `package.json`: PR thêm `session:cleanup`, working tree thêm `start:with-sla`; cả hai script hiện cùng tồn tại, không có xung đột văn bản. Các file mới về ticket workflow/UI và draft migration đang nằm ngoài PR, chưa được gắn vào runtime PR #2. Cần giữ chúng khi chủ dự án tự merge PR rồi đổi branch.
- 5 tài liệu trong `Diagrams/` và 7 ảnh gốc trong `Wireframe/` được kiểm kê, không bị sửa.

## Kết quả review mã

| Hạng mục PR | Nhận xét | Trạng thái |
| --- | --- | --- |
| `GET /tickets/:id` | END_USER chỉ thấy `COMMENT_ADDED` khi comment liên kết là `public` **và thuộc cùng ticket**; event comment mồ côi bị ẩn. Staff vẫn thấy toàn bộ. Không đổi hoặc xóa lịch sử lưu trong MySQL. | **PASS** với test HTTP + MySQL có phạm vi bên dưới. |
| RBAC/session | API đọc role và `is_active` hiện hành từ MySQL; test SQL xác minh role đổi, account vô hiệu, logout, CSRF/Origin. Test dùng session fixture, không chứng minh Google browser E2E. | **PASS** trong phạm vi fixture. |
| Public health/readiness | Response chỉ chứa trạng thái; readiness vẫn kiểm tra kết nối/schema MySQL. Lệnh kiểm thực tế trả 200 `UP` và 200 `READY`. | **PASS** tại thời điểm đo. |
| Dọn session | Mặc định chỉ dry-run, `--apply` mới xóa theo lô và kiểm lại hạn để tránh xóa session vừa gia hạn. Cấu hình pool xác minh schema/account; CLI chưa được phép chạy `--apply`. | Unit **PASS**, vận hành **NOT VERIFIED**. |
| CI | Workflow remote thành công nhưng không có MySQL service container/test job. | **PARTIAL**. |

Chưa thấy lỗi bảo mật chặn merge trong diff đã xem. `server/tests/integration/ticketApi.test.js` chứa phép kiểm history của PR nhưng đồng thời cập nhật tạm rule và SLA P1 dùng chung; không chạy file này theo phạm vi SQL chủ dự án đã phê duyệt. Do đó toàn bộ regression ticket lifecycle của PR vẫn **NOT VERIFIED** trong lượt này.

## MySQL integration được phê duyệt và đã chạy

Mọi test ghi fixture chỉ nhắm `smart_it_helpdesk_new_test`, qua cấu hình runtime `sih_new_test@127.0.0.1`. Trước phép ghi, test mới truy vấn `DATABASE(), CURRENT_USER()` và gọi `assertIdentity('test','runtime', ...)`. Không chạy migration/seed, không chạm hai schema lịch sử, không đổi SLA/rule dùng chung.

| Lệnh | Kết quả |
| --- | --- |
| `$env:NODE_ENV='test'; $env:RUN_PR2_PRIVACY_DB='1'; node --test server/tests/integration/pr2HistoryPrivacy.test.js` | **1 pass / 0 fail**. Tạo user/ticket/comment/history tổng hợp, kiểm END_USER thấy public nhưng không thấy internal/orphan, người lạ nhận 404, IT_AGENT/ADMIN thấy đủ; dọn bằng ID fixture. File test mới hiện **untracked**, chưa nằm trong PR. |
| `$env:NODE_ENV='test'; node --test --test-concurrency=1 server/tests/integration/userApi.test.js server/tests/integration/sessions.test.js` | **2 pass / 0 fail**. Test account/role/logout/CSRF và session MySQL; hai file vốn thuộc PR. |
| Kiểm đếm chỉ đọc trước/sau test | `users=0`, `tickets=0`, `ticket_comments=0`, `ticket_history=0`, `audit_logs=0`, `sessions=3`, `sla_policies=4` ở lần kiểm cuối; khớp baseline. Fixture được dọn sạch, session/policy có sẵn giữ nguyên. |

Test mới gắn session vào Express app cô lập để kiểm router hiện hành. Nó **không** thay thế kiểm thử OIDC thật, và chưa nằm trong commit PR.

## Các phép kiểm bổ sung tại working tree hiện tại

| Lệnh | Kết quả |
| --- | --- |
| `$env:NODE_ENV='test'; npm.cmd test` | Lượt sandbox đầu `21 pass / 9 fail` do Supertest bị chặn loopback `EACCES 127.0.0.1`; chạy lại với quyền localhost: **30 pass / 0 fail**. |
| `npm.cmd run test:frontend` | **4 file / 8 test pass**, exit 0. |
| `npm.cmd run build` | **PASS**, Vite 2041 modules; còn cảnh báo chunk `TicketProgress` 523,78 kB. |
| `git diff --check origin/main...HEAD` | Exit 0, không có lỗi whitespace trong PR. |
| `npm.cmd run session:cleanup` | Dry-run exit 0, báo 7 session hết hạn trên schema dev tại thời điểm kiểm tra; **không xóa**. |

## Kết luận và gate tiếp theo

**PR #2: PARTIAL** cho tích hợp cuối. Phần sửa lộ metadata ghi chú nội bộ và hai test role/session đã có bằng chứng MySQL thật **PASS 3/3 test có phạm vi**; CI success không được dùng thay kết quả này. Chưa chạy `ticketApi.test.js` do test đó sửa SLA P1/rule dùng chung; chưa chứng minh Google ba vai trò qua browser, chưa chạy cleanup `--apply` hoặc MySQL integration trên CI.

Chủ dự án đã chọn tự review/merge PR #2. Test bổ sung và báo cáo này chưa commit/push nên chưa thuộc PR. Trước khi chuyển branch sau merge, lưu riêng toàn bộ 13 tracked và các file untracked bằng phương án đã được chủ dự án cho phép, xác minh stash chứa đủ file, rồi khôi phục có kiểm tra; không ghi đè code đang làm.

Mô tả PR trên GitHub đã được cập nhật để phân biệt ba test MySQL cục bộ vừa PASS với các test chưa chạy và để ghi rõ test/báo cáo mới chưa nằm trong commit. PR vẫn open, chưa được merge trong lượt này.
