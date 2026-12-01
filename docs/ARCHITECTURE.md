# SMART IT HELPDESK — KIẾN TRÚC HỆ THỐNG (SYSTEM ARCHITECTURE)

## 1. Tổng Quan Kiến Trúc (Architecture Overview)

Smart IT Helpdesk được thiết kế theo mô hình **Layered Architecture + Modular Monolith + Repository Pattern + SOLID** trong cấu trúc Monorepo Single-Organization, kết hợp giữa Frontend Single Page Application (React 18 + Vite) và Backend RESTful API (Node.js + Express + Knex), lưu trữ dữ liệu tại MySQL 8.x.

```
+-----------------------------------------------------------------------------------+
|                                 CLIENT TIER                                       |
|  React 18 (Vite) + Tailwind CSS + React Router + Lucide Icons + Recharts          |
|  - AuthProvider & Session Cookie + CSRF Interceptor                               |
|  - 3-Role Workspaces (END_USER, IT_AGENT, ADMIN) & Specialty Routing UI           |
+------------------------------------------+----------------------------------------+
                                           | HTTP / REST API (/api/v1)
+------------------------------------------v----------------------------------------+
|                                 SERVER TIER                                       |
|  Node.js + Express Layered Modular Monolith                                       |
|  +-----------------------------------------------------------------------------+  |
|  | 1. Middleware Pipeline: Helmet, CORS, RateLimiter, BodyParser, Session,     |  |
|  |    CSRF + Origin Guard, Auth Guard (requireAuth/requireActiveUser/Admin),   |  |
|  |    Multer Single-Image Upload, Centralized Error Handler                    |  |
|  +-----------------------------------------------------------------------------+  |
|  | 2. Routes Layer (server/src/routes/*Routes.js):                             |  |
|  |    systemRoutes, authRoutes, userRoutes, ruleRoutes, notificationRoutes,    |  |
|  |    routingRoutes, ticketRoutes, analyticsRoutes                             |  |
|  +-----------------------------------------------------------------------------+  |
|  | 3. Validators & Controllers (server/src/validators/* & controllers/*):      |  |
|  |    Pure input validation before DB calls; thin HTTP request/response maps   |  |
|  +-----------------------------------------------------------------------------+  |
|  | 4. Application Services (server/src/services/*Service.js):                  |  |
|  |    Express-agnostic use-case orchestration & explicit MySQL transactions    |  |
|  |    (auth, user, ticket, attachment, rule, sla, routing, notification,       |  |
|  |     emailOutbox, analytics, system)                                         |  |
|  +-----------------------------------------------------------------------------+  |
|  | 5. Domain Policies & Integrations (policies/* & integrations/*):            |  |
|  |    - ticketPolicy: Vietnamese NFD normalizer, negation filter, P1-P4, SLA   |  |
|  |    - routingPolicy: Specialty unit decision, least-load agent selector      |  |
|  |    - Integrations: Google OIDC PKCE, Private Attachment FS, SMTP Transport  |  |
|  +-----------------------------------------------------------------------------+  |
|  | 6. Repositories (server/src/repositories/*Repository.js):                   |  |
|  |    Centralized Knex SQL queries & row locks (FOR UPDATE / FOR SHARE)        |  |
|  +-----------------------------------------------------------------------------+  |
+------------------------------------------+----------------------------------------+
                                           | SQL over TCP:3306 (mysql2 pool, UTC)
+------------------------------------------v----------------------------------------+
|                                DATA PERSISTENCE TIER                              |
|  MySQL 8.x Community Server                                                       |
|  - Development Database: `smart_it_helpdesk_new_dev`                              |
|  - Test Database: `smart_it_helpdesk_new_test`                                    |
|  - Core & Routing Entities: users, sessions, categories, tickets,                 |
|    ticket_comments, ticket_attachments, ticket_history, priority_rules,           |
|    sla_policies, notifications, email_outbox, audit_logs, routing_settings,       |
|    support_units, support_unit_memberships, category_unit_routes                  |
+-----------------------------------------------------------------------------------+
```

---

## 2. Kiến Trúc Frontend (Client-Side)

### 2.1 Cấu trúc Module hướng tính năng (Feature-Oriented Architecture)
- `src/api/client.js`: Khởi tạo API Client dùng Native Fetch API cấu hình kèm `credentials: 'include'` và header `X-CSRF-Token`.
- `src/App.jsx` & `src/components/AppShell.jsx`: Điều hướng, kiểm tra phiên đăng nhập, Login, tạo ticket, Kanban có phân trang/tìm kiếm/lọc server-side và chế độ preview development.
- `src/features/DashboardOverview.jsx` & `src/features/RealDashboard.jsx`: Tổng quan vận hành, KPI và biểu đồ SQL cho Admin.
- `src/features/TicketDetail.jsx`: Chi tiết ticket, hội thoại public/internal, ACK, trạng thái, thông tin phân tuyến và tệp đính kèm.
- `src/features/RulesPage.jsx`: Danh sách/dialog quy tắc từ khóa và cấu hình SLA P1–P4.
- `src/features/RoutingPage.jsx`, `AgentAvailability.jsx`, `TicketQueueNav.jsx`: Quản trị nhóm hỗ trợ, tuyến danh mục/từ khóa, trạng thái nhận việc và hàng chờ theo nhóm.
- `src/features/NotificationMenu.jsx`: Hộp thông báo in-app, lấy dữ liệu định kỳ 30 giây.
- `src/features/UsersPage.jsx`: Quản lý allowlist, vai trò và trạng thái hoạt động cho Admin.

### 2.2 Quản lý Phiên & Bảo mật Client
- Xác thực dựa trên Cookie `HttpOnly` lưu session ID trong MySQL.
- Phân quyền điều hướng: Frontend ẩn các tuyến quản trị đối với vai trò không phù hợp, đồng thời Backend luôn xác minh lại trạng thái `is_active` và `role` trực tiếp từ MySQL trên mỗi request thông qua `requireActiveUser` / `requireActiveAdmin`.

---

## 3. Kiến Trúc Backend Phân Tầng (Layered Backend Architecture)

### 3.1 Cấu trúc Thư mục (`server/src/`)
- `config/`: Cấu hình môi trường, database, session, Google OAuth, upload và SMTP.
- `constants/`: Hằng số miền nghiệp vụ (`USER_ROLES`, `PRIORITY_LEVELS`, `TICKET_STATUSES`, `ROUTING_DEFAULTS`, v.v.).
- `errors/`: Lớp lỗi chuẩn hóa `AppError`, `fail`, `routingError`.
- `utils/`: `asyncHandler`, kiểm tra chữ ký magic-byte ảnh (`imageSignature.js`), xử lý khoảng ngày UTC (`dateRange.js`).
- `db/`: Khởi tạo Knex connection pool (`index.js`), `DatabaseSessionStore` (`sessionStore.js`), và kiểm soát danh tính schema/account (`targetPolicy.js`).
- `middleware/`: `authMiddleware.js` (`requireAuth`, `requireRole`, `requireActiveUser`, `requireActiveAdmin`), `csrf.js`, `uploadMiddleware.js`, `errorHandler.js`.
- `validators/`: Kiểm tra dữ liệu đầu vào độc lập trước khi gọi tầng dịch vụ (`userValidator`, `ruleValidator`, `ticketValidator`, `routingValidator`, `notificationValidator`, `analyticsValidator`).
- `policies/`: Logic miền thuần túy không phụ thuộc I/O (`ticketPolicy.js`, `routingPolicy.js`).
- `repositories/`: Đóng gói toàn bộ truy vấn Knex theo từng bảng (`userRepository`, `categoryRepository`, `ticketRepository`, `commentRepository`, `attachmentRepository`, `historyRepository`, `ruleRepository`, `slaRepository`, `notificationRepository`, `emailOutboxRepository`, `auditRepository`, `routingRepository`, `analyticsRepository`).
- `integrations/`: Tích hợp bên ngoài (`googleOidcClient.js`, `attachmentStorage.js`, `smtpTransport.js`).
- `services/`: Điều phối nghiệp vụ và quản lý transaction độc lập với Express (`systemService`, `authService`, `userService`, `ruleService`, `slaService`, `notificationService`, `emailOutboxService`, `routingService`, `ticketService`, `attachmentService`, `analyticsService`).
- `controllers/`: Ánh xạ HTTP request/response mỏng (`*Controller.js`).
- `routes/`: Định nghĩa Express Router cho `/api/v1` (`*Routes.js`).
- `workers/`: Tiến trình nền `slaWorker.js` và `emailWorker.js` gọi trực tiếp vào `slaService` và `emailOutboxService`.
- `modules/`: Cầu nối re-export tương thích ngược cho các đường dẫn import cũ và thư mục dự thảo `ticketWorkflow/`.

### 3.2 Động Cơ Phân Loại Ưu Tiên Tự Động (`policies/ticketPolicy.js`)
- **Nguyên lý**: Phân loại tiền định (Deterministic), không phụ thuộc LLM bên ngoài.
- **Thuật toán chuẩn hóa tiếng Việt**:
  1. Chuyển văn bản về dạng chữ thường, chuẩn hóa Unicode NFD, khử dấu tổ hợp và chuyển `đ → d`.
  2. Tách mệnh đề theo dấu câu và khớp cụm từ theo ranh giới từ, bỏ qua các mệnh đề có tiền tố phủ định trực tiếp (`khong bi`, `khong con`, `da het`, `chua`).
- **Quy tắc quyết định**:
  - `impact === 'organization'` -> `P1`.
  - Khớp quy tắc `is_active = true` -> chọn mức ưu tiên cao nhất trong `P1`–`P4`.
  - Mặc định -> `P3`.
  - Lưu snapshot `priority_reason` và `priority_evidence` tại thời điểm tạo ticket.

### 3.3 Phân Tuyến Chuyên Môn & Giám Sát SLA (`services/routingService.js` & `services/slaService.js`)
- **Specialty Routing**: Phân tuyến theo danh mục và từ khóa kỹ thuật về 4 nhóm (`NETWORK`, `APPLICATION_LMS`, `HARDWARE_ONSITE`, `ACCOUNT_ACCESS`), phát hiện xung đột (`REVIEW_REQUIRED`) và tự động giao cho kỹ thuật viên đang bật nhận việc có số ticket mở thấp nhất (`least_open_then_oldest_assignment`).
- **SLA Monitoring & Email Outbox**: Chụp `response_deadline_at` và `resolution_deadline_at` khi tạo ticket; `slaWorker` quét theo trang và tạo cảnh báo `SLA_BREACH` chống trùng bằng `deduplication_key` kèm bản ghi `email_outbox` trong cùng transaction.
