# Smart IT Helpdesk — Tổng Quan Dự Án & Nhật Ký Triển Khai

> **Đề tài:** *Hệ thống quản lý ticket phản hồi sự cố có ưu tiên tự động (Smart IT Helpdesk cho quản lý độ tin cậy hệ thống)*  
> **Chủ đề học thuật:** *Reliability Engineering in Networked User Systems* · *Error Prevention Strategies* · *Human-Centred Computing (Accessible, Adaptive, Connected)*  
> **Repository:** `https://github.com/MinhNguyen-code/Smart-AI-Helpdesk.git` (nhánh `main`)  
> **Domain dự kiến:** `btechelpdesk.ap.vn`

---

## 1. Bức Tranh Tổng Thể & Ánh Xạ Đề Tài 12

| Yêu cầu của Đề tài 12 | Hiện thực hóa trong hệ thống |
| --- | --- |
| **Stack công nghệ** | Frontend: **React + Vite 7** · Backend: **Node.js + Express** · Database: **MySQL 8.4.13 (Knex)** |
| **Đầu vào báo cáo sự cố** | Form tạo ticket (`CreateTicket.jsx`) với tiêu đề, mô tả, mức ảnh hưởng (`individual` / `department` / `organization`), danh mục hoặc tự động phân loại, và đính kèm ảnh PNG/JPG/WebP (≤ 10 MB). |
| **Rule-based logic gắn ưu tiên** | **Auto-Triage v2:** chuẩn hóa tiếng Việt có dấu/không dấu (`đ`), từ khóa P1–P4, xử lý câu phủ định (*"không bị sập"*), alias catalog + bounded fuzzy matching + **Rule Simulator** (`POST /api/v1/triage/simulate`). |
| **Bảng theo dõi tiến độ** | Kanban & Danh sách ticket hỗ trợ cả **3 trạng thái** (`OPEN` → `IN_PROGRESS` → `RESOLVED`) và **5 trạng thái** (`OPEN` → `IN_PROGRESS` ↔ `PENDING_USER` → `RESOLVED` → `CLOSED`, kèm `REOPEN`). |
| **Thông báo & Cảnh báo SLA Breach** | `slaWorker.js` chạy nền quét hạn phản hồi/xử lý & tự tạo thông báo cảnh báo; hỗ trợ **SLA Pause** (tự động đóng băng đồng hồ SLA khi chờ người dùng phản hồi `PENDING_USER`). |
| **Báo cáo hiệu suất & Độ tin cậy** | Dashboard thống kê **MTTA, MTTR, tỷ lệ tuân thủ SLA, tỷ lệ giải quyết, số vi phạm SLA, tồn đọng đang mở, thời gian tạm dừng SLA TB**, biểu đồ theo ngày/mức độ/danh mục, **Outage Hotspots** và nút **Xuất báo cáo CSV**. |
| **Error Prevention Strategies** | Cảnh báo ticket trùng lặp & cụm sự cố diện rộng khi đang nhập tiêu đề (`GET /api/v1/tickets/similar`), Idempotency Key (`request_id`) chống bấm đúp, kiểm tra magic-bytes ảnh, chặn đóng ticket cha khi còn subtask chưa xong, Smart Copilot hướng dẫn tự xử lý trước khi tạo ticket. |
| **Human-Centred Computing** | Giao diện thích ứng theo 3 vai trò (`END_USER`, `IT_AGENT`, `ADMIN`), `skip-link` & `aria-live` hỗ trợ A11y, Smart Copilot hỗ trợ người dùng không rành IT, và **Chat nội bộ 2 kênh** kết nối trực tiếp User ↔ IT Agent & nội bộ đội IT. |

---

## 2. Kiến Trúc Hệ Thống

### 2.1 Backend Phân Lớp (`server/src/`)
Luồng xử lý tuân thủ tách lớp độc lập giữa HTTP và domain logic:

```text
Routes (server/src/routes/*.js)
  └─▶ Controllers (server/src/controllers/*.js)
        ├─▶ Validators (server/src/validators/*.js)   [Kiểm tra đầu vào trước khi chạm DB]
        └─▶ Services (server/src/services/*.js)       [Điều phối nghiệp vụ & transaction]
              ├─▶ Policies (server/src/policies/*.js) [Pure domain rules: Triage, SLA, Routing, Subtasks, Outage]
              ├─▶ Integrations (server/src/integrations/*.js) [Google OIDC, Gemini AI, SMTP, Disk Upload]
              └─▶ Repositories (server/src/repositories/*.js) [Truy vấn Knex/MySQL]
```

- **Background Workers (`server/src/workers/`):**
  - `slaWorker.js`: quét vi phạm/sắp trễ hạn SLA theo chu kỳ với exponential backoff retry và graceful shutdown.
  - `emailWorker.js`: xử lý bảng `email_outbox` qua SMTP với cơ chế theo dõi `activeTick` khi tắt tiến trình (`SIGINT`/`SIGTERM`).

### 2.2 Frontend Feature-Based (`src/`)
- `src/features/auth/`: đăng nhập Google OAuth + khôi phục phiên.
- `src/features/dashboard/`: `DashboardOverview.jsx`, `RealDashboard.jsx`, `PreviewDashboard.jsx`.
- `src/features/tickets/`: `CreateTicket.jsx`, `TicketDetail.jsx`, `TicketSubtasksPanel.jsx`, `TicketWorkflowActions.jsx`, `TicketProgress.jsx`, `TicketQueueNav.jsx`.
- `src/features/routing/`: `RoutingPage.jsx`, `AgentAvailability.jsx`, `TicketRoutingControls.jsx`, `TicketRoutingInfo.jsx`.
- `src/features/rules/`: `RulesPage.jsx` (quản lý rule P1–P4, SLA policy và Triage Simulator).
- `src/features/chat/`: `InternalChatPage.jsx` (trao đổi trực tiếp 2 kênh).
- `src/features/users/` & `src/features/notifications/`: quản trị tài khoản allowlist và chuông thông báo.
- `src/components/`: `AppShell.jsx`, `SmartCopilotWidget.jsx`, `SupportVisual.jsx` (lazy-load Three.js).

### 2.3 Bảo Mật & Phân Quyền (RBAC)
- **3 vai trò:** `ADMIN`, `IT_AGENT`, `END_USER`.
- **Xác thực:** Google OAuth 2.0 + PKCE (`googleOidcClient.js`), lưu session trong MySQL (`DatabaseSessionStore`), kiểm tra allowlist người dùng (`is_active = true`).
- **Bảo vệ API:** Helmet security headers, CORS strict origin, CSRF token (`verifyCsrf`) cho mọi mutation, Rate limiting (`apiLimiter`, `authLimiter`), kiểm tra magic-bytes (`imageSignature.js`) và lưu ảnh riêng tư ngoài web root (`server/private-uploads/`).
- **Cô lập dữ liệu DB (`server/src/db/targetPolicy.js`):** kiểm tra chặt `DATABASE()` và `CURRENT_USER()` khớp chính xác từng môi trường `development` (`smart_it_helpdesk_new_dev`), `test` (`smart_it_helpdesk_new_test`), `production` (`smart_it_helpdesk_prod`).

---

## 3. Cơ Sở Dữ Liệu (11 Migrations `server/migrations/`)

1. `20261110000001_create_initial_schema.js` — Bảng nền tảng (`users`, `categories`, `tickets`, `ticket_comments`, `ticket_attachments`, `ticket_history`, `priority_rules`, `sla_policies`, `audit_logs`).
2. `20261111000002_add_sessions_and_evidence.js` — Lưu session DB và chứng cứ xử lý.
3. `20261112000003_expand_priority_levels.js` — Mở rộng 4 mức độ ưu tiên `P1`–`P4`.
4. `20261116000004_unique_rule_keyword.js` — Chống trùng lặp từ khóa rule.
5. `20261116000005_acknowledged_at.js` — Mốc thời gian tiếp nhận `acknowledged_at` (tính MTTA).
6. `20261116000006_email_outbox.js` — Hàng đợi gửi mail giao dịch (`email_outbox`) & thông báo (`notifications`).
7. `20261125000007_add_ticket_routing.js` — Đơn vị hỗ trợ (`support_units`), thành viên (`support_unit_memberships`), `routing_status`, `owner_unit_id`.
8. `20261201000008_workflow_states_and_sla_pause.js` — Mở rộng `PENDING_USER` / `CLOSED`, `closed_at`, `pending_user_started_at`, `sla_paused_seconds`.
9. `20261201000009_add_ticket_subtasks.js` — Bảng `ticket_tasks` cho phép phân rã việc con đa đơn vị.
10. `20261201000010_add_performance_indexes.js` — Index tối ưu truy vấn (`idx_tickets_created_at`, `idx_tickets_assignee_status`, `idx_notifications_recipient_read`).
11. `20261201000011_add_internal_chat_messages.js` — Bảng `chat_messages` cho 2 kênh `SUPPORT` và `IT_INTERNAL`.

---

## 4. Tổng Hợp Những Gì Đã Thực Hiện & Hoàn Thiện Trong Quá Trình Phát Triển

### 4.1 Sửa lỗi & Tối ưu kỹ thuật (Maintenance & Stabilization)
1. **Ràng buộc đóng ticket cha theo Subtasks (`server/src/services/ticketService.js`):** gắn `assertParentCanResolveWithSubtasks` vào `updateTicketStatusForUser` để chặn chuyển `RESOLVED` khi vẫn còn subtask chưa hoàn thành.
2. **Hiển thị Outage Hotspots trên Dashboard (`src/features/dashboard/RealDashboard.jsx`, `src/styles/frosted-glass.css`):** nối API `GET /api/v1/analytics/hotspots?windowMinutes=60&minTicketCount=3` và dựng banner cảnh báo sự cố diện rộng.
3. **Chuyển ngữ cảnh từ Smart Copilot sang Form tạo Ticket (`src/App.jsx`, `src/features/tickets/CreateTicket.jsx`):** truyền `initialCopilotPrompt` qua props (thay vì gọi `useLocation()` trực tiếp trong component) để vừa tự điền tiêu đề/mô tả từ Copilot, vừa giữ component test độc lập không cần bọc `<Router>`.
4. **Tách bundle Three.js (`src/components/SupportVisual.jsx`):** chuyển sang `import('three')` động trong `useEffect`, giảm kích thước main entry xuống ~545 kB và tách `three.module` (~753 kB) thành chunk riêng.
5. **Chặn phân tuyến lại ticket đã đóng (`server/src/services/routingService.js`):** bổ sung kiểm tra trạng thái `CLOSED` song song với `RESOLVED` trong `ticketRoutingPermissions`, `presentRouting`, và `manualRouteTicket`.
6. **Graceful Shutdown cho Email Worker (`server/src/workers/emailWorker.js`):** theo dõi `activeTick` để chờ tick đang chạy hoàn tất trước khi đóng SMTP transport và DB pool.
7. **Index hiệu năng DB (`server/migrations/20261201000010_add_performance_indexes.js`):** bổ sung 3 composite/lookup index cho `tickets` và `notifications`.
8. **Ổn định test & cấu hình E2E (`src/features/dashboard/DashboardRedesign.test.jsx`, `e2e/production-states.spec.js`):** tăng timeout `waitFor` cho chunk lazy `recharts` và cập nhật assertion minh họa đăng nhập.

### 4.2 Tính năng mới bám sát Đề tài 12 & Yêu cầu Thực tế
1. **Error Prevention — Cảnh báo Ticket trùng lặp (`GET /api/v1/tickets/similar`):**
   - Backend: `validateSimilarTicketQuery` (`ticketValidator.js`), `findSimilarAuthorizedTickets` (`ticketRepository.js`), `findSimilarTicketsForUser` (`ticketService.js`), `handleFindSimilarTickets` (`ticketController.js`, `ticketRoutes.js`). Tôn trọng RBAC: `END_USER` chỉ thấy ticket đang mở của chính mình + cảnh báo Outage Hotspot toàn hệ thống.
   - Frontend: `CreateTicket.jsx` tự động debounce 350ms khi gõ tiêu đề (≥ 4 ký tự) và hiển thị hộp cảnh báo `role="status"` (`aria-live="polite"`).
2. **Reliability Engineering — Chỉ số Độ tin cậy & Xuất báo cáo CSV:**
   - Mở rộng `analyticsRepository.js` & `analyticsService.js` với `resolvedCount`, `openBacklogCount`, `slaBreachedCount`, `avgSlaPausedSeconds`, `resolutionRatePercent`.
   - `RealDashboard.jsx` hiển thị dải **Chỉ số Độ tin cậy Hệ thống** và nút **Xuất báo cáo CSV** (UTF-8 BOM mở trực tiếp bằng Excel).
3. **Chatbot AI API chống farm token (`POST /api/v1/copilot/ask`):**
   - `server/src/integrations/geminiClient.js`: tích hợp Gemini API (`gemini-3.8-flash`) với **Domain-Locked System Prompt** (chỉ trả lời sự cố IT & quy trình Smart IT Helpdesk, từ chối mọi yêu cầu ngoài lề).
   - `server/src/validators/copilotValidator.js` & `server/src/services/copilotService.js`: giới hạn input **≤ 500 ký tự**, output **`maxOutputTokens: 350`**, cache **5 phút**, quota **15 lượt / 10 phút / user**, và tự động **fallback về rule-based `buildCopilotAdvice`** khi API quá tải (`503`), lỗi mạng hoặc hết quota.
   - `SmartCopilotWidget.jsx`: hiển thị phần **Tư vấn AI theo ngữ cảnh dự án** kèm badge nguồn (`Gemini AI` / `Rule-based`) và bộ đếm ký tự.
4. **Chat nội bộ 2 kênh (`/chat`):**
   - Migration `20261201000011_add_internal_chat_messages.js` tạo bảng `chat_messages`.
   - Backend (`chatRoutes.js`, `chatController.js`, `chatService.js`, `chatRepository.js`, `chatValidator.js`): hỗ trợ 2 kênh `SUPPORT` (`END_USER` ↔ `IT_AGENT`/`ADMIN`) và `IT_INTERNAL` (chỉ `IT_AGENT`/`ADMIN`, chặn `403` với `END_USER`).
   - Frontend (`src/features/chat/InternalChatPage.jsx`, `AppShell.jsx`, `App.jsx`): hỗ trợ chọn người nhận cụ thể hoặc gửi chung, auto-polling 4 giây, hoạt động cả ở chế độ xem mẫu (`?preview=1`).

### 4.3 Quản trị, GitHub & Môi trường
- **Đồng bộ tài khoản Google OAuth trên `development`:** kích hoạt 8 tài khoản thực tế (`binmin109@gmail.com` ADMIN, `nguyenbinhminh.2221.vn@gmail.com` ADMIN, `nguyenbinhminh.1009.vn@gmail.com` IT_AGENT, `theundertaker1133@gmail.com` IT_AGENT, `nguyenhuuducanh2004@gmail.com` IT_AGENT, `nguyenbinhminh.2006.vn@gmail.com` END_USER, `dinhthanh23092006@gmail.com` END_USER, `nonamevn1302@gmail.com` END_USER).
- **Cấu hình `.env` local:** chạy trên `http://localhost:5173` với `VITE_API_BASE_URL=/api/v1`, `GEMINI_MODEL=gemini-3.8-flash`, và đã gỡ sạch công cụ tunnel tạm `cloudflared` khỏi máy.
- **GitHub (`origin/main`):** đã đưa code lên nhánh mặc định `main` qua các commit `2f03739`, `2a104f5`, `90c7f38` (đợt cập nhật mới nhất gồm Duplicate Prevention, Reliability KPIs/CSV, Gemini Copilot & Internal Chat đang sẵn sàng trên working tree để commit khi chốt).

---

## 5. Kết Quả Kiểm Thử Đã Xác Minh

- **Database Migrations (`db:migrate` & `db:migrate:test`):** toàn bộ `001`–`011` đã chạy thành công trên MySQL `8.4.13` (`smart_it_helpdesk_new_dev` và `smart_it_helpdesk_new_test`).
- **Backend Unit & API Tests (`npm.cmd test`):** **71 / 71** pass (`0` fail, `0` skipped).
- **Frontend Tests (`npm.cmd run test:frontend -- --maxWorkers=2`):** **11 / 11** files, **30 / 30** tests pass (`0` fail).
- **Production Build (`npm.cmd run build`):** build Vite thành công, `InternalChatPage` (`9.69 kB`) và `three.module` (`753.31 kB`) được tách chunk riêng.

---

## 6. Lộ Trình Deploy Production (VinaHost VPS + `btechelpdesk.ap.vn`)

1. **Hạ tầng:** VPS VinaHost **CheapSSD 3** (3 GB RAM / 3 vCPU / 60 GB SSD, **Ubuntu 24.04 LTS**) + tên miền **`btechelpdesk.ap.vn`** (hoàn tất EKYC và trỏ bản ghi `A` cho `@` và `www` về IP VPS).
2. **Dịch vụ trên VPS:** cài Node.js 22/24, MySQL 8.x, Nginx, Certbot (HTTPS), PM2.
3. **Database Production:** tạo schema `smart_it_helpdesk_prod` và 2 user `sih_prod_app` (DML) + `sih_prod_migrate` (DDL) theo đúng [targetPolicy.js](file:///d:/Smart%20IT%20Helpdesk/server/src/db/targetPolicy.js).
4. **Build & Chạy:**
   - Build frontend: `VITE_API_BASE_URL=/api/v1 npm run build`
   - Chạy PM2 cho 2 process: `node server/src/index.js` và `node server/src/workers/slaWorker.js`
   - Nginx trỏ `/` vào `dist/` và reverse proxy `/api/` → `http://127.0.0.1:5000` (`client_max_body_size 15M;`), bật SSL bằng `certbot --nginx`.
5. **Google OAuth:** thêm `https://btechelpdesk.ap.vn` (JavaScript origins) và `https://btechelpdesk.ap.vn/api/v1/auth/google/callback` (Redirect URIs) trên Google Cloud Console.
