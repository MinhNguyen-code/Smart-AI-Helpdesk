# Smart IT Helpdesk — bản tổng kết thành quả dự án

**Mốc tổng hợp:** 19/11/2026 (Asia/Bangkok)

**Workspace:** `D:\Smart IT Helpdesk`

**Trạng thái nghiệm thu tổng thể:** **PARTIAL**

> Tài liệu này tổng hợp những gì đã có trong mã nguồn, bằng chứng kiểm thử và báo cáo theo giai đoạn. **Có mã**, **đã chạy test**, **đã nghiệm thu bằng Google thật** và **mới là đề xuất** là bốn mức bằng chứng khác nhau. Các số test từ những ngày khác nhau không được cộng lại. Tôi không đọc hoặc ghi giá trị bí mật, không chạy migration/seed, không sửa dữ liệu MySQL để lập báo cáo này.

## 1. Kết quả nhìn nhanh

| Hạng mục | Kết quả có thể xác nhận | Giới hạn |
|---|---|---|
| Kiến trúc | Ứng dụng đơn tổ chức React/Vite + Express/Knex + MySQL 8.x, ba vai trò `ADMIN`, `IT_AGENT`, `END_USER`. | Không phải triển khai production. |
| Tài liệu thiết kế | 5 file trong `Diagrams/`, đủ 7 ảnh JPG gốc trong `Wireframe/`; có bảng ánh xạ từng ảnh. | Ảnh gốc được giữ tại chỗ. |
| Database riêng | Hai schema `smart_it_helpdesk_new_dev` và `smart_it_helpdesk_new_test` dùng account runtime riêng; truy vấn chỉ đọc ngày 19/11 xác nhận MySQL 8.4.13, mỗi schema 14 bảng và 6 migration. | Hai schema lịch sử không thuộc phạm vi dự án; báo cáo này không chạy SQL ghi. |
| Nghiệp vụ MVP | Có mã API cho Google OIDC, ticket, Rules P1–P4, SLA, notification, quản trị user và analytics; có giao diện cho 7 màn wireframe. | Nghiệm thu ba vai trò bằng Google thật chưa hoàn tất. |
| Kiểm thử gần nhất được ghi | Checkpoint 19/11: backend unit/API **30/30**, frontend **8/8**, production build **PASS**. | Đây là baseline hiện hành được ghi tại [Auto-Triage report](phase-reports/AUTO-TRIAGE-V2-REPORT.md), không phải test vừa chạy lại khi viết file này. |
| GitHub | PR #1 tổ chức repository đã merge vào `main`; PR #2 bảo mật/CI còn mở, CI của commit PR #2 có kết luận `success`. | Các sửa đổi chưa commit trong working tree chưa nằm trong PR/main. |

**Kết luận:** phần lớn đường đi kỹ thuật của MVP đã được xây dựng và có kiểm thử tự động, nhưng Google E2E ba vai trò, SMTP thật, kỳ đo uptime 99%, một số kiểm thử tích hợp sau PR #2 và Auto-Triage v2 vẫn thiếu bằng chứng hoàn tất. Xem [nghiệm thu cuối](phase-reports/FINAL-ACCEPTANCE-2026-11-17.md), [bản tiếp tục](phase-reports/FINAL-ACCEPTANCE-CONTINUATION-2026-11-17.md) và [nhật ký tiến độ](DAILY_PROGRESS.md).

## 2. Nền tảng và quyết định kiến trúc

- Dự án được triển khai ngay tại root đã chỉ định; không phụ thuộc schema lịch sử. [AGENTS.md](../AGENTS.md), [Codex.md](../Codex.md) và [PROJECT_SPEC.md](PROJECT_SPEC.md) là cơ sở quyết định phạm vi.
- Stack hiện có: React 18, Vite 7, Tailwind CSS, React Router, Lucide React, Recharts; backend Node.js/Express, Knex/mysql2 và MySQL 8.x. `package.json` còn có Vitest, React Testing Library, Supertest và Playwright. Xem [package.json](../package.json) và [ARCHITECTURE.md](ARCHITECTURE.md).
- Quyết định đã được chủ dự án xác nhận: Google OIDC + server-side session thay form mật khẩu trong wireframe; ba vai trò thay bốn vai trò trong ERD cũ; P1–P4 thay mô tả URGENT/NORMAL hai mức; MVP một tổ chức thay sơ đồ SaaS đề xuất. Giá trị URGENT/NORMAL cũ vẫn được schema/logic nhận để tương thích dữ liệu lịch sử của dự án. [PROJECT_SPEC.md](PROJECT_SPEC.md).
- API phiên bản `/api/v1`; `/health` là liveness, `/ready` kiểm MySQL/schema. MySQL lưu UTC; frontend hiển thị theo múi giờ người dùng. Cấu hình phát triển và kiểm thử tách account/schema. [API_SPEC.md](API_SPEC.md), [knexfile.js](../knexfile.js), [targetPolicy.js](../server/src/db/targetPolicy.js).

## 3. Thành quả theo các checkpoint

| Giai đoạn | Phần đã làm | Tình trạng nghiệm thu ở thời điểm báo cáo |
|---|---|---|
| Day 1 — Foundation | React/Vite, Express, Knex, migration đầu, health/readiness và tài liệu nền. Sau đó đã kết nối MySQL thật trên schema mới. | PARTIAL tại Day 1; kết nối/migration riêng được xác minh ở checkpoint 11/11. [Day 1](phase-reports/DAY-01-REPORT.md), [isolated integration](phase-reports/ISOLATED-INTEGRATION-2026-11-11.md). |
| Day 2 — Auth/RBAC | Google OIDC Authorization Code + PKCE/state/nonce, allowlist, liên kết Google `sub`, session MySQL, ba vai trò và Login hai cột. | PARTIAL: IT_AGENT từng có bằng chứng browser Google; ADMIN/END_USER và tài khoản ngoài allowlist chưa được nghiệm thu đủ bằng phiên thật. [Day 2](phase-reports/DAY-02-REPORT.md). |
| Day 3 — Ticket Core | Tạo/list/detail, category, comment, assignment, ACK, trạng thái, history, audit và ảnh đính kèm riêng tư. | PARTIAL: API/MySQL integration lịch sử PASS; luồng Google ba vai trò trên browser và restart toàn ứng dụng còn cần nghiệm thu. [Day 3](phase-reports/DAY-03-REPORT.md). |
| Day 4 — Rules/SLA | Rules CRUD chỉ Admin, P1–P4, SLA policies, tính deadline, SLA worker, màn danh sách và dialog quy tắc. | PARTIAL: API/MySQL và preview được kiểm; Admin browser Google thật chưa hoàn tất. [Day 4](phase-reports/DAY-04-REPORT.md). |
| Day 5 — Kanban/notification | Kanban ba cột, chi tiết ticket, notification lưu MySQL và số chưa đọc. | PARTIAL: có test API/MySQL; chưa đủ luồng browser với ticket mới qua Google thật. [Day 5](phase-reports/DAY-05-REPORT.md). |
| Day 6 — Analytics/UI | Dashboard SQL, MTTA/MTTR/SLA, biểu đồ, lọc ngày và ảnh so sánh 7 màn. | PARTIAL: aggregation và responsive có test; Admin browser thật chưa nghiệm thu. [Day 6](phase-reports/DAY-06-REPORT.md). |
| Day 7 — Acceptance | Unique keyword chống ghi đồng thời, ACK tường minh, email outbox, worker recovery, benchmark, availability monitor, browser fixture và kiểm thử bảo mật. | PARTIAL cho toàn dự án vì Google/SMTP/uptime; những phép thử đã chạy có phạm vi rõ. [Day 7](phase-reports/DAY-07-REPORT.md), [final acceptance](phase-reports/FINAL-ACCEPTANCE-2026-11-17.md). |
| 17–19/11 — Bảo trì/thiết kế tiếp | Tổ chức ba báo cáo frontend trong PR #1; PR #2 hardening và CI; đề xuất workflow 5 trạng thái; tài liệu Auto-Triage v2 và AI fallback. | PR #1 đã merge. PR #2 còn mở. Workflow mới và Auto-Triage v2 chưa là runtime được nghiệm thu. [Security report](phase-reports/SECURITY-CI-HARDENING-REPORT.md), [workflow report](phase-reports/TICKET-WORKFLOW-RBAC-REPORT.md), [triage report](phase-reports/AUTO-TRIAGE-V2-REPORT.md). |

## 4. Chức năng đang có trong ứng dụng

### Xác thực, phiên và phân quyền

- [authRoutes.js](../server/src/modules/authRoutes.js) bắt đầu đăng nhập Google, kiểm `state`, `nonce`, PKCE, ID token và email đã xác minh; đối chiếu allowlist MySQL/Google `sub`; tái tạo session sau đăng nhập và hủy session khi logout. [sessionStore.js](../server/src/db/sessionStore.js) lưu phiên trong MySQL. **Mã có**, một phiên IT_AGENT từng được xác minh bằng browser; không coi test fixture là Google E2E cho ADMIN/END_USER.
- [app.js](../server/src/app.js) gắn Helmet, CORS, rate limiter, session, CSRF/Origin guard và các router. User/Rule/Analytics APIs đọc lại vai trò và trạng thái active từ MySQL. [userRoutes.js](../server/src/modules/userRoutes.js) cho Admin thêm user được phép, đổi vai trò/trạng thái và ghi audit; bản ghi chưa có Google `sub` chỉ được liên kết sau callback hợp lệ.
- Preview UI chỉ được bật trong Vite development và có nhãn dữ liệu minh họa; bản production yêu cầu session. Browser fixture đã kiểm `?preview=1` không mở trang Admin trong bản build. Đây là bằng chứng guard, không phải bằng chứng đăng nhập Google. [App.jsx](../src/App.jsx), [API_SPEC.md](API_SPEC.md).

### Ticket, ưu tiên và SLA

- [ticketRoutes.js](../server/src/modules/ticketRoutes.js) cung cấp category/agent list, ticket list/search/detail, tạo ticket, comment public/internal, assignment, ACK, chuyển `OPEN → IN_PROGRESS → RESOLVED`, upload/download ảnh. Tạo ticket dùng transaction ghi priority evidence, SLA deadline snapshot, history, audit và notification. Status/assignment/ACK có row lock và version check; không phải mọi mutation đều có cùng cơ chế version trong router hiện hành.
- Ảnh PNG/JPEG/WebP tối đa 10 MB lưu trong `server/private-uploads/` với tên nội bộ; tải qua API kiểm quyền, không phục vụ tĩnh. UI hỗ trợ chọn/dán/kéo ảnh, xem trước và thử upload lại khi thất bại. Tạo ticket và upload ảnh là hai request riêng: nếu upload thất bại sau khi ticket đã lưu, UI hướng người dùng mở ticket để thử lại. [CreateTicket.jsx](../src/features/CreateTicket.jsx), [TicketDetail.jsx](../src/features/TicketDetail.jsx).
- [ticketPolicy.js](../server/src/modules/ticketPolicy.js) phân loại rule-based: chuẩn hóa Unicode NFD, bỏ dấu/`đ`, khớp cả cụm có ranh giới; tổ chức ảnh hưởng toàn hệ thống → P1; nhiều rule khớp chọn ưu tiên cao nhất; không khớp → P3. Kết quả và hạn SLA được chụp lúc tạo, không tự thay đổi theo rule/policy mới. Engine hiện **chưa** hỗ trợ alias, lỗi gõ hoặc phủ định; `không bị mất mạng` vẫn có thể bị gán P1. [Đặc tả v2](AUTO_TRIAGE_V2_SPEC.md) và [test matrix](AUTO_TRIAGE_TEST_MATRIX.md) là kế hoạch chưa triển khai.
- [ruleRoutes.js](../server/src/modules/ruleRoutes.js) có CRUD rule và chỉnh SLA P1–P4 chỉ Admin, ghi audit. Unique index `uq_priority_rules_normalized_keyword` chặn trùng ở tầng MySQL; test lịch sử gửi hai POST cùng từ khóa cho một 201 và một 409. [slaWorker.js](../server/src/workers/slaWorker.js) quét hạn phản hồi/giải quyết, tạo cảnh báo bền vững và dùng deduplication key; [superviseWorkers.ps1](../server/scripts/superviseWorkers.ps1) có thử nghiệm recovery trên Windows.

### Thông báo, email và báo cáo

- [notificationService.js](../server/src/modules/notificationService.js), [notificationRoutes.js](../server/src/modules/notificationRoutes.js) và [NotificationMenu.jsx](../src/features/NotificationMenu.jsx) hỗ trợ notification in-app bền vững, unread count, xem danh sách và đánh dấu đã đọc. Các sự kiện tạo ticket, assignment, reply và SLA ghi notification trong MySQL.
- [emailWorker.js](../server/src/workers/emailWorker.js) xử lý `email_outbox` bằng lease, retry/backoff và trạng thái gửi. Test với sender giả lập đã được báo cáo; **SMTP provider thật và inbox delivery chưa xác minh** vì cần cấu hình cục bộ và recipient thử được phép. `sent` chỉ là SMTP accepted. [Final acceptance](phase-reports/FINAL-ACCEPTANCE-2026-11-17.md).
- [analyticsRoutes.js](../server/src/modules/analyticsRoutes.js) truy vấn SQL cho tổng ticket, ngày, category, priority, SLA và các trung bình. `mttaSeconds` dùng ACK tường minh, `firstResponseSeconds` dùng phản hồi public đầu tiên của staff, `mttrSeconds` dùng thời điểm RESOLVED. Dashboard lấy API thật ở chế độ đăng nhập, không dùng KPI preview cho dữ liệu live. [RealDashboard.jsx](../src/features/RealDashboard.jsx), [API_SPEC.md](API_SPEC.md).

## 5. Bảy màn hình theo wireframe gốc

Nguồn gốc và tên đầy đủ của từng ảnh nằm trong [wireframes_mapping.md](references/wireframes_mapping.md). Ảnh chụp desktop đối chiếu `01-login.png` đến `07-rule-dialog.png` nằm tại [design-review/desktop](screenshots/design-review/desktop/); các bộ [frontend-redesign](screenshots/frontend-redesign/), [live-api](screenshots/live-api/) và [acceptance-production](screenshots/acceptance-production/) có điều kiện chụp khác nhau.

| Màn | Thành phần đã có | Bằng chứng/giới hạn |
|---|---|---|
| SCR-01 Login | Hai cột, giới thiệu dịch vụ và nút Google; Three.js tải có điều kiện. | Google thay form mật khẩu theo kiến trúc được duyệt; Google ba vai trò chưa nghiệm thu đủ. |
| SCR-02 Tạo ticket | Form căn giữa, title/impact/category/description/ảnh, validation và phản hồi lỗi. | UI có cả preview lẫn API thật; upload là request sau khi tạo ticket. |
| SCR-03 Kanban | Sidebar hẹp, ba cột OPEN/IN_PROGRESS/RESOLVED, tìm kiếm, lọc priority, SLA countdown và thẻ ticket. | Preview dùng dữ liệu minh họa có nhãn; live lấy API phân trang. |
| SCR-04 Ticket detail | Modal hai vùng, mô tả, ảnh, hội thoại, history, SLA, assignee, status và phản hồi. | Quyền API vẫn quyết định dữ liệu được xem/tải; workflow 5 trạng thái chưa gắn. |
| SCR-05 Dashboard | Bốn KPI, biểu đồ ticket theo ngày, category/priority và lọc ngày. | Preview là số mẫu có nhãn; trang live gọi analytics SQL. |
| SCR-06 Rule list | Bảng/tìm kiếm/toggle/add/edit/delete và phần SLA policies. | Admin-only trên API; phiên Google Admin thật chưa nghiệm thu đủ. |
| SCR-07 Rule dialog | Keyword, P1–P4, active flag, validation, lưu/hủy và trạng thái lỗi. | Bố cục bám wireframe; chưa có pixel diff định lượng. |

Giao diện đã dùng design tokens ở [FRONTEND_DESIGN_SYSTEM.md](FRONTEND_DESIGN_SYSTEM.md), có kiểm các viewport 1440, 1280, 950, 768 và 390 px, focus modal, loading/error/retry và reduced motion theo báo cáo. Khác biệt có chủ ý: Google thay mật khẩu, form thêm category, Rules thêm SLA, mobile xếp lại bố cục. Chưa có chứng nhận WCAG toàn diện hoặc phép đo pixel fidelity. [FRONTEND_VISUAL_AUDIT.md](phase-reports/FRONTEND_VISUAL_AUDIT.md), [FRONTEND_REDESIGN_REPORT.md](phase-reports/FRONTEND_REDESIGN_REPORT.md).

## 6. Database, migration và an toàn dữ liệu

Truy vấn **chỉ đọc ngày 19/11** đã xác minh `DATABASE()` và `CURRENT_USER()` trước khi kiểm kê. Cả hai schema dự án đều chạy MySQL **8.4.13**, có **14 bảng**, **6 migration**, **4 category**, **6 priority rule** và **4 SLA policy**. Account runtime là `sih_new_app@127.0.0.1` cho dev và `sih_new_test@127.0.0.1` cho test. Mã [targetPolicy.js](../server/src/db/targetPolicy.js) phân biệt thêm account migration. Không in mật khẩu, không truy cập/ghi hai schema lịch sử `smart_it_helpdesk_dev` và `smart_it_helpdesk_test`.

| Migration hiện có trong cả hai schema | Mục đích |
|---|---|
| `20261110000001_create_initial_schema.js` | Các bảng MVP ban đầu, FK/index. |
| `20261111000002_add_sessions_and_evidence.js` | Session MySQL và bằng chứng phân loại. |
| `20261112000003_expand_priority_levels.js` | Mở rộng mức ưu tiên P1–P4, giữ legacy. |
| `20261116000004_unique_rule_keyword.js` | Unique normalized keyword, có preflight chống dữ liệu trùng. |
| `20261116000005_acknowledged_at.js` | Mốc ACK độc lập với phản hồi kỹ thuật. |
| `20261116000006_email_outbox.js` | Outbox bền vững cho email. |

Nguồn migration: [server/migrations](../server/migrations/), thiết kế bảng: [DATABASE_DESIGN.md](DATABASE_DESIGN.md), kế hoạch cô lập: [ISOLATION-PLAN.md](database/ISOLATION-PLAN.md). File `server/migrations-pending/20261118000007_ticket_workflow_states.js` là **draft ngoài thư mục Knex discovery, chưa áp dụng**. Không xem năm trạng thái là schema đang hoạt động.

## 7. Bảo mật, độ tin cậy và vận hành

| Cơ chế đã có | Bằng chứng | Giới hạn cần nhớ |
|---|---|---|
| Session HttpOnly, Google PKCE/state/nonce, CSRF + Origin, security headers/CORS/rate limit | [authRoutes.js](../server/src/modules/authRoutes.js), [app.js](../server/src/app.js), [csrf.js](../server/src/middleware/csrf.js) | Auth E2E thật ba vai trò chưa đạt; không có bộ test bảo mật toàn diện. |
| RBAC/IDOR cho ticket, user, rule, analytics, attachment | Các route backend và integration tests lịch sử trong [server/tests](../server/tests/) | PR #2 sửa lộ metadata history của internal note ở branch hiện tại, chưa merge main; SQL regression sau sửa chưa chạy lại trong checkpoint PR #2. |
| Transaction, FK, unique, version/row lock, snapshot priority/SLA | [ticketRoutes.js](../server/src/modules/ticketRoutes.js), [migrations](../server/migrations/) | Không tuyên bố mọi thao tác đã idempotent; đề xuất workflow mới còn chờ tích hợp. |
| Liveness/readiness và session cleanup dry-run mặc định | [systemRoutes.js](../server/src/modules/system/systemRoutes.js), [cleanupSessions.js](../server/scripts/cleanupSessions.js) | Session cleanup `--apply` chưa được vận hành/lên lịch. |
| SLA worker, Windows supervisor, availability monitor | [slaWorker.js](../server/src/workers/slaWorker.js), [superviseWorkers.ps1](../server/scripts/superviseWorkers.ps1), [monitorAvailability.js](../server/scripts/monitorAvailability.js) | Recovery đã thử cục bộ/giả lập; startup sau reboot và uptime ≥99% qua kỳ quan sát chưa chứng minh. |

Business-hours monitor mặc định theo `Asia/Ho_Chi_Minh`, thứ Hai–Sáu 08:00–17:00 trong tài liệu gần nhất; lịch chính thức và URL vận hành vẫn cần chủ dự án xác nhận. `report:availability` yêu cầu đủ ít nhất 10 ngày làm việc và độ phủ mẫu ≥95% trước khi kết luận chỉ tiêu 99%. [TEST_PLAN.md](TEST_PLAN.md), [continuation report](phase-reports/FINAL-ACCEPTANCE-CONTINUATION-2026-11-17.md).

## 8. Kiểm thử và số đo đã có

| Thời điểm/nguồn | Kết quả được ghi | Phạm vi thực sự |
|---|---|---|
| 17/11, [Final Acceptance](phase-reports/FINAL-ACCEPTANCE-2026-11-17.md) | Backend 20/20; MySQL integration 9/9; frontend 4/4; browser preview 8/8; browser API/MySQL 2/2; production guard 1/1; build PASS; audit 0 vulnerabilities. | Integration/browser dùng schema test và session fixture; không chứng minh Google ba vai trò thật. |
| 17/11, [Final Acceptance Continuation](phase-reports/FINAL-ACCEPTANCE-CONTINUATION-2026-11-17.md) | Backend 22/22; rollback DB 1/1; preview 9/9; production fixture 7/7; build PASS; audit 0 vulnerabilities. | Full integration có fixture SQL không chạy lại trong lượt đó; không cộng với bảng trên. |
| 17/11, [Frontend Redesign](phase-reports/FRONTEND_REDESIGN_REPORT.md) | Backend 22/22; frontend 4/4; preview 10/10; production fixture 8/8; build PASS. | Snapshot khác, không chứng minh OAuth/live MySQL cho từng màn. |
| 19/11, [Auto-Triage report](phase-reports/AUTO-TRIAGE-V2-REPORT.md) | Unit 21/21; backend unit/API 30/30; frontend 8/8; build PASS; `git diff --check` exit 0. | Test bao gồm unit workflow chưa gắn runtime. Chưa có test engine v2 hay SQL-writing integration mới. |
| 19/11, kiểm tra cho báo cáo này | `db:check` dev/test PASS; read-only inventory mỗi schema 14 bảng/6 migration/4 category/6 rule/4 SLA policy; GitHub PR #2 open và workflow run trên head có kết luận success. | Chỉ đọc. Không chạy lại unit/frontend/browser/build trong lượt lập file này. |

**Hiệu năng có điều kiện đo:**

- Rule engine v1 thuần hàm ở checkpoint 19/11: 4 rule mẫu, 10.000 lượt, p95 **0,035 ms**; 500 rule tổng hợp + mô tả 20.000 ký tự, p95 **2,967 ms** cho no-match. Không gồm HTTP/MySQL/tải đồng thời; chưa đo v2.
- Triage API/MySQL lịch sử: p95 **21 ms** trên 20 mẫu tuần tự; chưa đo tải đồng thời. [Final Acceptance](phase-reports/FINAL-ACCEPTANCE-2026-11-17.md).
- Kanban production sau cải tiến frontend: p95 **168/468/806 ms** ở 1/4/8 client, mỗi mức 40 lượt với API fixture, render 30 thẻ/trang. `total=3000` chỉ là metadata phân trang; **không** chứng minh SQL xử lý 3.000 ticket thật. [Frontend Redesign](phase-reports/FRONTEND_REDESIGN_REPORT.md), [benchmark JSON](benchmarks/kanban-production-fixture.json).
- `/ready` production + MySQL thật: p95 **5,7/6,1/11,8 ms** ở 1/4/8 client, 120 GET, 0 lỗi tại checkpoint 17/11. Đây là endpoint readiness, không phải latency ticket API. [Continuation](phase-reports/FINAL-ACCEPTANCE-CONTINUATION-2026-11-17.md), [benchmark JSON](benchmarks/readiness-production.json).
- Build 19/11 PASS với Vite 7.3.8; còn cảnh báo chunk `TicketProgress` **523,78 kB minified**. Chưa có phép đo mạng yếu/GPU yếu của thay đổi UI chưa commit. [Auto-Triage report](phase-reports/AUTO-TRIAGE-V2-REPORT.md).

## 9. Tài sản bàn giao và trạng thái Git

- Các tài liệu chính: [PROJECT_SPEC.md](PROJECT_SPEC.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DATABASE_DESIGN.md](DATABASE_DESIGN.md), [API_SPEC.md](API_SPEC.md), [TEST_PLAN.md](TEST_PLAN.md), [DAILY_PROGRESS.md](DAILY_PROGRESS.md), [PROJECT_FOLDER_REVIEW.md](PROJECT_FOLDER_REVIEW.md) và các [phase reports](phase-reports/). Báo cáo lịch sử được giữ nguyên theo thời điểm; số liệu cũ không bị viết lại thành số liệu mới.
- Repository hiện có **264 file Git theo dõi** theo `git ls-files` ngày 19/11. PR #1 đã tổ chức ba báo cáo frontend và merge vào main. [PR #2](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/pull/2) có head `829e762`, còn **open/chưa merge**; GitHub Actions `CI` trên commit đó báo `completed/success`. CI hiện chưa có MySQL integration job. [Security report](phase-reports/SECURITY-CI-HARDENING-REPORT.md).
- Working tree hiện có nhiều file modified/untracked về UI, worker và ticket workflow, cùng bộ tài liệu Auto-Triage v2 mới. Chúng **chưa commit** và không mặc nhiên thuộc main. File tổng kết này cũng là file mới chưa stage. Không stash, reset, commit, push hoặc merge trong lượt lập báo cáo.
- [TICKET_WORKFLOW_SPEC.md](TICKET_WORKFLOW_SPEC.md), [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md), [TICKET_STATE_MACHINE.md](TICKET_STATE_MACHINE.md), các service `server/src/modules/ticketWorkflow/`, patch tích hợp và migration-pending là **đề xuất chưa gắn router/runtime**. Mode đang chạy vẫn là ba trạng thái; test unit của proposal không thay bằng chứng HTTP/MySQL. [Workflow report](phase-reports/TICKET-WORKFLOW-RBAC-REPORT.md).
- [AUTO_TRIAGE_V2_SPEC.md](AUTO_TRIAGE_V2_SPEC.md), [AUTO_TRIAGE_TEST_MATRIX.md](AUTO_TRIAGE_TEST_MATRIX.md), [AI_FALLBACK_DESIGN.md](AI_FALLBACK_DESIGN.md) là tài liệu Phase A/B. **Chưa có engine v2, AI provider, AI worker, migration AI hoặc feature flag production.** Phase B vẫn design-only.

## 10. Việc còn thiếu để chuyển PARTIAL thành PASS

1. **Hoàn tất Git dependency:** chủ dự án review/merge PR #2. Bảo toàn working tree chưa commit trước khi tạo branch riêng cho Auto-Triage v2; chủ dự án đã cho phép stash có tên và khôi phục sau, nhưng thao tác này chưa chạy.
2. **Google E2E thật:** ADMIN và END_USER đăng nhập qua phiên tương tác được chủ dự án cấp; kiểm `/auth/me`, tài khoản ngoài allowlist được phép thử, ticket ảnh → notification → IT_AGENT ACK/nhận/phản hồi/giải quyết → ADMIN Rules/SLA/users/dashboard/audit → restart persistence. Không dùng cookie/token/mật khẩu cá nhân trong báo cáo.
3. **Auto-Triage v2:** triển khai alias/fuzzy có giới hạn, xử lý phủ định và evidence v2 trên branch tính năng sau gate PR; chạy test âm/dương và benchmark quy mô đại diện. Baseline hiện có false positive `không bị mất mạng` → P1.
4. **MySQL integration sau PR #2 và workflow:** muốn chạy test có tạo/xóa fixture hoặc migration mới phải xác minh schema/account test và có quyền riêng đúng phạm vi. Workflow năm trạng thái cần phê duyệt sản phẩm, migration và rollout độc lập; không chạy migration draft hiện tại.
5. **SMTP:** chủ dự án cấu hình provider ở `.env` cục bộ và chỉ định recipient thử được phép; xác minh kết nối, outbox/retry, SMTP accepted và inbox delivery theo bằng chứng riêng.
6. **Phi chức năng:** đo ticket API/Kanban với MySQL và tải đồng thời đại diện; xử lý/đo chunk 3D trên thiết bị yếu; rà WCAG/contrast/screen reader; xác nhận giờ làm việc/URL vận hành và quan sát đủ kỳ để đánh giá mục tiêu uptime 99%.

**Verdict cuối tại 19/11/2026: PARTIAL.** Đây là sản phẩm có mã nguồn, schema riêng, bảy màn hình và các test kỹ thuật đáng kể. Những phần chưa có bằng chứng ở trên vẫn là **NOT VERIFIED/BLOCKED theo từng hạng mục**, không được tính là đã hoàn thành MVP cuối hoặc production-ready.

