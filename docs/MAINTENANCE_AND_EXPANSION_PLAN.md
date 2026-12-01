# Kế hoạch Bảo trì & Mở rộng Hệ thống Smart IT Helpdesk

> Tài liệu tổng hợp từ kết quả kiểm toán kỹ thuật toàn diện (System Audit) trên 3 mảng: **Backend & Database**, **Frontend & E2E/Build**, và **Git, CI/CD, Security & Operations**.

---

## 1. Hiện trạng tổng thể hệ thống (System Health Check)

### 1.1. Backend & Database
- **Backend Tests (`$env:NODE_ENV='test'; npm.cmd test`):** **67/67 passed** (0 failed, thời gian chạy ~2.46s, chạy với loopback socket).
- **Database (`npm.cmd run db:check` & `npm.cmd run db:check:test`):**
  - Hệ quản trị: **MySQL 8.4.13**.
  - Hai môi trường hiện hoạt động: `smart_it_helpdesk_new_dev` (`sih_new_app@127.0.0.1`) và `smart_it_helpdesk_new_test` (`sih_new_test@127.0.0.1`).
  - Toàn bộ migrations `001`–`009` (bao gồm `20261201000008_workflow_states_and_sla_pause.js` và `20261201000009_add_ticket_subtasks.js`) đã được áp dụng thành công trên cả `dev` và `test`.
  - Mục tiêu `production` (`smart_it_helpdesk_prod`, `sih_prod_app`, `sih_prod_migrate`) đã được khai báo trong `server/src/db/targetPolicy.js` và `knexfile.js`, tuy nhiên chưa thể migrate/provision trực tiếp (xem Mục 2).

### 1.2. Frontend & Build
- **Frontend Unit/Component Tests (`npm.cmd run test:frontend -- --maxWorkers=2`):**
  - Tổng thời gian: **68.95s** (import 70%), exit code `1`.
  - Kết quả: **9/10 test files passed**, **27/28 tests passed**, **1 failed**.
  - Test lỗi: `src/features/dashboard/DashboardRedesign.test.jsx` (`renders Tổng quan with 4 real KPI cards, 3-column workflow preview, MTTR chart, and P1/P2 high-priority table`, `5350ms`) — `waitFor` timeout ở 5000ms khi chờ heading `"Tổng quan"` do `DashboardOverview` dùng `React.lazy()` trong `src/App.jsx` và cold import (kèm `recharts`) trong Vitest/jsdom vượt quá 5s.
- **Production Build (`npm.cmd run build` / `vite build`):**
  - Exit code `0` trong **33.70s** (2053 modules).
  - Cảnh báo chunk **>500 kB**:
    - `dist/assets/index-BGK_Mq-j.js`: **1,068.39 kB** (gzip **281.59 kB**).
    - Các chunk khác: `generateCategoricalChart-DSaXyXcZ.js` (`411.82 kB`, gzip `114.14 kB`), `DashboardOverview-C6WhitDV.js` (`38.74 kB`), `PieChart-BlVULFav.js` (`26.29 kB`), `RulesPage-CLHPAIOH.js` (`20.73 kB`), `RoutingPage-DHQYEQQN.js` (`15.58 kB`), `RealDashboard-DkEK6tK1.js` (`14.88 kB`), `PreviewDashboard-At1oWZP3.js` (`10.48 kB`), `UsersPage-B-IKhdiM.js` (`9.80 kB`), `index-BiZI-vmt.css` (`72.24 kB`, gzip `13.65 kB`).

### 1.3. Git, CI/CD & Operations
- **Git Working Tree:**
  - Nhánh hiện tại: `codex/latest-project-snapshot-2026-12-01` (HEAD `c84ff20 refactor(server): extract domain and repository modules`).
  - Có **155 dirty entries** trong `git status --short` (bao gồm các file xóa/hợp nhất legacy, refactor backend/frontend, và các thư mục untracked như `server/migrations-pending/`, `docs/archive/`, 5 thư mục ảnh trong `docs/screenshots/`, `e2e/scripts/`).
  - `.gitignore` đã loại trừ đúng `.env`, `*.pem`, `*.key`, `server/private-uploads/*` (trừ `.gitkeep`), `server/monitoring/*.jsonl`, `.ci-evidence/`, `logs/`.
- **CI Pipeline (`.github/workflows/ci.yml`):**
  - Hiện có 3 jobs: `unit-and-build`, `browser-regression`, `mysql-integration`.
  - Chỉ trigger trên nhánh `main` (`push` / `pull_request`); các nhánh snapshot/feature chưa tự động chạy CI cho tới khi mở PR vào `main`.
- **Operations & Monitoring:**
  - `server/src/app.js` đã bật `trust proxy` khi `config.isProduction || TRUST_PROXY === 'true'`.
  - Giám sát khả dụng (`server/scripts/monitorAvailability.js`) ghi log `/api/v1/health`, `/api/v1/ready`, `/login` ra `server/monitoring/*.jsonl` (mặc định chu kỳ 60s), chưa có webhook/alerting khi lỗi.
  - Giám sát worker (`server/scripts/superviseWorkers.ps1`) hiện chỉ hỗ trợ Windows PowerShell (`Mutex`, `node.exe`).

---

## 2. Các điểm nghẽn & rủi ro cần xử lý ngay (Immediate Action Items / Technical Debt)

### 2.1. Mức độ Nghiêm trọng (Critical / Blockers)
1. **Blocker migrate & provision Production DB:**
   - Các migration `server/migrations/20261116000004_unique_rule_keyword.js`, `...005_acknowledged_at.js`, `...006_email_outbox.js`, và `...007_add_ticket_routing.js` đang hardcode `'smart_it_helpdesk_new_test' ? 'test' : 'development'` trước khi gọi `assertIdentity()`. Khi chạy trên `production` (`smart_it_helpdesk_prod` / `sih_prod_migrate`), hệ thống sẽ lỗi `DATABASE_IDENTITY_REJECTED` (hiện chỉ có `008` và `009` kiểm tra `targets.production.schema`).
   - `server/scripts/provisionDatabase.js` mới chỉ provision schema và tài khoản `dev`/`test`, chưa provision `smart_it_helpdesk_prod` (`sih_prod_app`, `sih_prod_migrate`).
2. **Mâu thuẫn Bundle & E2E Spec ở màn hình `/login`:**
   - `src/App.jsx` (L10) import trực tiếp `SupportVisual` (`src/components/SupportVisual.jsx`), kéo toàn bộ `three` (`three@^0.187.0`) vào main bundle gây phình kích thước lên **1,068.39 kB**.
   - Đồng thời, `e2e/production-states.spec.js` (L120–132) lại assert `.login-hero-illustration svg` và số lượng `canvas` bằng `0` — mâu thuẫn trực tiếp với việc `SupportVisual.jsx` render `<canvas>` của Three.js.
3. **Đứt gãy luồng handoff `SmartCopilotWidget` → `CreateTicket`:**
   - `src/components/SmartCopilotWidget.jsx` (L320) điều hướng tới `/tickets/new` kèm `{ state: { copilotPrompt: prompt } }`, nhưng `src/features/tickets/CreateTicket.jsx` không đọc `useLocation().state?.copilotPrompt`, làm mất nội dung người dùng đã nhập ở Copilot.
4. **Lỗi test `DashboardRedesign.test.jsx`:**
   - Cần xử lý timeout 5000ms do cold import `React.lazy` của `DashboardOverview` + `recharts` trong Vitest/jsdom (tăng timeout `waitFor` hoặc preload module trong test).

### 2.2. Mức độ Cao & Trung bình (High / Medium Technical Debt)
5. **N+1 Queries trong danh sách Ticket (`server/src/services/ticketService.js`, `routingService.js`):**
   - `listTicketsForUser` (`ticketService.js:110-123`) gọi `presentRouting()` cho từng ticket, phát sinh truy vấn lặp lại cho `findUnitMembership`, `findSupportUnitById`, và `listAssignableUnitAgents`. `queueCounts` (`ticketService.js:103-108`) cũng chạy 4 câu `COUNT(*)` tuần tự. Cần batch-load units/memberships/assignable agents trước khi map.
6. **Thiếu kiểm tra trạng thái `CLOSED` trong Routing (`server/src/services/routingService.js`):**
   - `ticketRoutingPermissions` (`:161, :165`), `presentRouting` (`:204`), và `manualRouteTicket` (`:450`) chỉ kiểm tra `RESOLVED` mà bỏ sót `CLOSED` (khác với `subtaskPolicy.js:11,19` và `ticketService.js:521`).
7. **Dead-code / Phân mảnh module Workflow chưa gắn route:**
   - Các file `server/src/services/ticketWorkflowService.js`, `ticketWorkflowRead.js`, `ticketCreationService.js`, `policies/ticketStateMachine.js`, `policies/ticketWorkflowPolicy.js` không được mount vào bất kỳ route/controller nào (chỉ chạy trong `server/tests/*/ticketWorkflow.test.js`), trong khi HTTP API thật dùng `ticketController.js` -> `ticketService.js` -> `ticketPolicy.js`. Cần hợp nhất hoặc loại bỏ để tránh lệch logic.
8. **Thiếu Database Index cho các truy vấn nóng:**
   - Thiếu index trên `tickets(created_at)` (dùng bởi cả 5 truy vấn trong `analyticsRepository.js`), `tickets(assignee_id, status)`, và `notifications(recipient_id, is_read)`.
9. **Rủi ro tắt đột ngột ở `emailWorker.js` & Host bind ở `index.js`:**
   - `server/src/workers/emailWorker.js:12-17` không `await` hàm `tick()` đang chạy dở khi nhận `SIGINT`/`SIGTERM` (khác với `slaWorker.js:41-47`), dễ gây đóng `transport.close()`/`db.destroy()` giữa chừng khi đang gửi mail.
   - `server/src/index.js` gọi `app.listen(config.port)` chưa cấu hình host bind (như `127.0.0.1` sau Nginx).
10. **Sai lệch dữ liệu & đồng bộ Frontend:**
    - `SmartCopilotWidget.jsx` (L71–76) hardcode `SLA_BY_PRIORITY` (`P2: 30/240`, `P3: 60/480`, `P4: 120/1440`) khác với `RulesPage.jsx` `samplePolicies` (`P2: 60/480`, `P3: 240/1440`, `P4: 480/2880`), và `buildDeterministicSimulation` thiếu bộ lọc phủ định tiếng Việt (`không bị`, `không còn`) như `proposeTicketSubtasks` ở backend.
    - `TicketSubtasksPanel.jsx` (L5–10) hardcode `SUPPORT_UNITS` thay vì lấy danh sách đơn vị đang active từ `/routing/settings` hoặc `/routing/capabilities`.
    - Trên mobile (`@media (max-width: 650px)` tại `src/styles/frosted-glass.css:1547-1554`), nhãn nút FAB `.copilot-widget` quá dài dễ chật chội ở màn hình `390px`.
11. **Rác Git & Lỗ hổng CI:**
    - `server/migrations-pending/` chứa `20261201000008_add_ticket_subtasks.js` (trùng lặp với `009` đã nằm trong `server/migrations/`).
    - CI chưa chạy `test:browser:workflow` (`ticket-workflow.contract.spec.js`), chưa có bước `lint`, chưa kiểm tra dữ liệu `008`/`009` trong `ciRoutingMigration.js`/`ciDatabaseEvidence.js`, và chưa chạy thử `slaWorker`/`emailWorker`.

---

## 3. Kế hoạch Bảo trì định kỳ (Maintenance Plan)

| Tần suất | Hạng mục bảo trì | Chi tiết thực hiện & Công cụ |
| :--- | :--- | :--- |
| **Hằng ngày** | **Giám sát Worker & Email Outbox** | Kiểm tra trạng thái chạy của `slaWorker` (`start:with-sla` / `worker:sla`) và `emailWorker` (`worker:email`). Theo dõi hàng đợi `email_outbox` để phát hiện email lỗi/kẹt. |
| **Hằng ngày** | **Kiểm tra Availability Logs** | Rà soát log tại `server/monitoring/*.jsonl` do `server/scripts/monitorAvailability.js` ghi lại cho `/api/v1/health`, `/api/v1/ready`, và `/login`. |
| **Hằng ngày** | **Sao lưu dữ liệu (Backup)** | Backup đồng bộ cả MySQL database và thư mục file đính kèm `server/private-uploads/` (`UPLOAD_DIR`) để đảm bảo tính toàn vẹn dữ liệu giữa DB metadata và file vật lý. |
| **Hằng tuần** | **Dọn dẹp Session & Orphan Attachments** | Kiểm tra và dọn dẹp các phiên đăng nhập hết hạn. Đối chiếu các file trong `server/private-uploads/` (hiện có `.routing-recovery` và tệp upload) với bảng attachments trong DB để xóa file mồ côi (cần viết script audit bổ sung vào `server/scripts/`). |
| **Hằng tuần** | **Tinh chỉnh Auto-Triage Rules & Aliases** | Rà soát các ticket bị phân loại sai hoặc phải manual-route nhiều để cập nhật `priority_rules`, `sla_policies` và từ điển alias trong `server/src/constants/triageAliasCatalog.js`. |
| **Hằng tháng** | **Diễn tập Khôi phục (Backup & Restore Drill)** | Thực hiện restore bản sao lưu MySQL + `server/private-uploads/` lên môi trường staging/test độc lập, xác minh toàn vẹn bảng `001`–`009` (bao gồm `ticket_tasks` và attachment tải về được). |
| **Hằng tháng** | **Dependency & Security Audit** | Chạy `npm audit --audit-level=high`, cập nhật các bản vá bảo mật cho `server/` và frontend dependencies; kiểm tra quyền truy cập tài khoản DB (`sih_prod_app` vs `sih_prod_migrate`). |
| **Trước mỗi đợt Release** | **Full Verification Gate** | 1. Chạy `$env:NODE_ENV='test'; npm.cmd test` (67/67 pass).<br>2. Chạy `npm.cmd run test:frontend -- --maxWorkers=2` (100% pass).<br>3. Chạy `npm.cmd run build` (kiểm tra bundle size).<br>4. Chạy `db:check` / `db:check:test` và toàn bộ Playwright E2E (`preview`, `routing`, `workflow`, `production`).<br>5. Rà soát tài liệu `docs/DEPLOYMENT_GUIDE.md` khớp với cấu hình thực tế. |

---

## 4. Lộ trình Mở rộng (Expansion Roadmap)

### Phase 1: Hoàn thiện Vận hành & CI (Operational & CI Readiness)
- **Chuẩn hóa & Push Git:**
  - Phân nhóm 155 thay đổi hiện tại thành các commit sạch (1: xóa/hợp nhất legacy; 2: backend refactor + migrations `008`/`009` + unit tests; 3: frontend modularization).
  - Xử lý/dọn dẹp `server/migrations-pending/` (loại bỏ file trùng lặp), quyết định giữ/archive `docs/archive/`, `docs/screenshots/`, `e2e/scripts/`.
- **Hoàn thiện CI 3-job pass:**
  - Cập nhật `.github/workflows/ci.yml` để trigger thêm trên nhánh chính/snapshot khi cần, bổ sung `test:browser:workflow` vào `browser-regression`.
  - Mở rộng `server/scripts/ciRoutingMigration.js` và `ciDatabaseEvidence.js` để kiểm chứng schema + dữ liệu mẫu cho migration `008` (5-state/SLA pause) và `009` (`ticket_tasks`).
- **Mở khóa Production DB & Migration:**
  - Sửa `004`–`007` để dùng `targetPolicy` hỗ trợ `smart_it_helpdesk_prod` thay vì hardcode `dev`/`test`.
  - Bổ sung nhánh `production` vào `server/scripts/provisionDatabase.js`.
  - Bổ sung index cho `tickets(created_at)`, `tickets(assignee_id, status)`, `notifications(recipient_id, is_read)`.
  - Cập nhật `server/src/index.js` hỗ trợ host bind (ví dụ `127.0.0.1`) và đồng bộ lại `docs/DEPLOYMENT_GUIDE.md` §3.
- **Kích hoạt SMTP & Worker Supervision trên Linux VPS:**
  - Cấu hình đầy đủ `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` trong môi trường production; sửa `emailWorker.js` để graceful shutdown chờ `tick()` hoàn tất.
  - Viết cấu hình `systemd` hoặc `PM2` cho API server, `slaWorker`, `emailWorker`, và `monitorAvailability.js` (kèm script backup/restore đồng bộ MySQL + `server/private-uploads/`).
- **Live Google OAuth 4-Unit Acceptance:**
  - Thay thế 5 tài khoản `[TEST]` (`@routing-test.example.invalid`, `google_sub: null`) bằng các tài khoản Google OAuth `IT_AGENT` thật cho đủ 4 đơn vị (`NETWORK`, `APPLICATION_LMS`, `HARDWARE_ONSITE`, `ACCOUNT_ACCESS`) và nghiệm thu luồng đăng nhập/điều phối thực tế.

### Phase 2: Nâng cao Trải nghiệm & Tính năng (UX & Feature Completeness)
- **Hoàn thiện UI luồng 5 trạng thái (`PENDING_USER` / `CLOSED` / `REOPEN`) & SLA Pause Indicator:**
  - Nâng cấp `TicketProgress.jsx` và `src/features/previewData.js` từ 3 bước (`OPEN`, `IN_PROGRESS`, `RESOLVED`) lên hỗ trợ đầy đủ 5 trạng thái.
  - Hiển thị huy hiệu/chỉ báo **SLA đang tạm dừng (SLA Paused)** rõ ràng trên UI khi `ticket.status === 'PENDING_USER'`.
  - Bổ sung kiểm tra trạng thái `CLOSED` vào `server/src/services/routingService.js` để đồng bộ với `ticketService.js` và `subtaskPolicy.js`.
- **Auto-Triage Rule Dry-Run ngay trong `RulesPage`:**
  - Tích hợp khung thử nghiệm (Dry-Run) gọi `/api/v1/triage/simulate` trực tiếp trong `src/features/rules/RulesPage.jsx` để Admin kiểm tra độ chính xác của rule/keyword trước khi lưu.
- **Tối ưu Bundle & Đồng bộ Copilot / Subtasks:**
  - Xử lý xung đột `SupportVisual.jsx` vs `e2e/production-states.spec.js`; áp dụng `React.lazy` / `manualChunks` trong Vite cho `three` và `recharts` để đưa main chunk xuống dưới ngưỡng cảnh báo **500 kB**.
  - Nối `location.state?.copilotPrompt` vào `CreateTicket.jsx`; đồng bộ bảng SLA và logic lọc phủ định tiếng Việt giữa `SmartCopilotWidget.jsx` và backend; lấy danh sách đơn vị động trong `TicketSubtasksPanel.jsx`; tối ưu nhãn FAB Copilot trên màn hình mobile `390px`.
  - Xử lý N+1 query trong `ticketService.js` (`listTicketsForUser`, `queueCounts`) và dọn dẹp các module workflow chưa mount.
  - Bổ sung E2E tests cho `TicketSubtasksPanel`, `SmartCopilotWidget`, và `DashboardOverview` (`/`).

### Phase 3: Mở rộng Quy mô, AI & Observability (Scale, AI & Observability)
- **AI/LLM Fallback Pilot có kiểm soát (`AI_FALLBACK_DESIGN.md`):**
  - Triển khai thử nghiệm AI/LLM fallback cho các ticket mà rule-based/alias triage không khớp hoặc độ tin cậy thấp, đảm bảo giữ nguyên cơ chế deterministic làm lớp chính và có kiểm soát chi phí/độ trễ.
- **Bulk Outage Action khi có Hotspot:**
  - Đưa cảnh báo Hotspot ra `DashboardOverview.jsx` (bên cạnh `RealDashboard.jsx`), đồng thời bổ sung thao tác **Bulk Outage Action** cho phép gộp, gắn thẻ sự cố diện rộng, hoặc cập nhật/phản hồi hàng loạt các ticket thuộc cùng một Hotspot.
- **Audit Log Viewer trên Admin UI:**
  - Xây dựng giao diện tra cứu `audit_logs` ngay trên trang quản trị để Admin theo dõi lịch sử thay đổi rule, routing, phân quyền, và thao tác subtask.
- **Business-Hours SLA Calendar:**
  - Mở rộng bộ tính toán SLA (`slaWorker` và policy liên quan) để hỗ trợ lịch làm việc theo giờ hành chính / ngày nghỉ lễ thay vì chỉ đếm phút tuyến tính 24/7.
