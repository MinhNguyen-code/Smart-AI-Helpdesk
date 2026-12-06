# SMART IT HELPDESK (Hệ thống Quản lý Ticket Phản hồi Sự cố Tự động)

# Tiếp nhận dự án 2.0

Ứng dụng hiện hữu; không scaffold lại. Đọc [AGENTS.md](AGENTS.md) → [Codex.md](Codex.md) → [trạng thái](docs/IMPLEMENTATION_STATUS.md) và [handoff](docs/HANDOFF.md). [Master Specification 2.0](docs/PROJECT_SPEC.md) điều hành nâng cấp; các phần MVP/phase report cũ bên dưới giữ làm lịch sử. Local First, production chỉ sau owner nghiệm thu và cho phép riêng.

> **Academic Research Focus**: Reliability Engineering in Networked User Systems & Error Prevention Strategies.

Smart IT Helpdesk là hệ thống quản lý yêu cầu hỗ trợ sự cố tập trung cho môi trường làm việc và học tập số, tích hợp động cơ phân loại mức độ ưu tiên tự động tiền định (**Auto-Triage v2**), phân tuyến chuyên môn đa nhóm kèm bóc tách nhiệm vụ phối hợp (**Specialty Routing & Subtasks**), trợ lý chẩn đoán bước 1 (**Smart IT Copilot**), phát hiện cụm sự cố diện rộng (**Outage Hotspot Detector**) và giám sát thời gian xử lý cam kết (**SLA Monitoring**).

---

## 1. Công nghệ Sử dụng (Tech Stack)

- **Frontend**: React 18, Vite 7, Tailwind CSS, React Router DOM 7, Lucide React, Recharts, Three.js (lazy-loaded WebGL 3D hero).
- **Backend**: Node.js (ESM), Express 4 (Layered Modular Monolith + Repository Pattern), Knex.js, mysql2.
- **Database**: MySQL 8.x (`smart_it_helpdesk_new_dev`, `smart_it_helpdesk_new_test`, `smart_it_helpdesk_prod`); hai schema không có `new`/`prod` là dữ liệu lịch sử ngoài phạm vi dự án.
- **Authentication**: Google OpenID Connect / OAuth 2.0 Authorization Code Flow với PKCE, state/nonce và session lưu trữ MySQL server-side.
- **Testing**: Node.js Test Runner (`node --test`), Supertest, Vitest, React Testing Library, Playwright.

---

## 2. Cấu trúc Dự án (Monorepo Layout)

```text
D:\Smart IT Helpdesk
├── src/                               # Frontend React + Vite
│   ├── api/                           # API client (credentials + CSRF token)
│   ├── components/                    # AppShell, SmartCopilotWidget, SupportVisual (3D WebGL)
│   ├── features/                      # Modules: auth, tickets, rules, routing, dashboard, notifications, users
│   └── styles/                        # Design tokens, frosted-glass & login-refresh CSS
├── server/                            # Backend Express (Layered Modular Monolith)
│   ├── src/
│   │   ├── config/                    # Cấu hình môi trường, DB, OAuth, Upload, SMTP
│   │   ├── constants/                 # Domain constants & curated Vietnamese triage alias catalog
│   │   ├── errors/                    # Chuẩn hóa AppError / fail / routingError
│   │   ├── utils/                     # asyncHandler, dateRange, magic-byte imageSignature
│   │   ├── db/                        # Knex pool, MySQL sessionStore, targetPolicy (dev/test/prod)
│   │   ├── policies/                  # Pure domain logic: ticketPolicy (v2), routingPolicy, subtaskPolicy, copilotPolicy, outageDetectorPolicy
│   │   ├── repositories/              # Knex persistence layer (14 repositories + query builders)
│   │   ├── integrations/              # Google OIDC client, private attachment FS, SMTP transport
│   │   ├── validators/                # Input validation layer (tách biệt hoàn toàn khỏi DB/Express)
│   │   ├── services/                  # Express-agnostic application services & transactions
│   │   ├── controllers/               # Thin HTTP adapters
│   │   ├── routes/                    # REST API routers (/api/v1)
│   │   ├── middleware/                # Auth/RBAC/ActiveUser guards, CSRF, upload, errorHandler
│   │   ├── workers/                   # SLA breach scanner & transactional email outbox worker
│   │   └── app.js                     # Express application wiring
│   ├── migrations/                    # 10 Knex migrations (001 → 010)
│   ├── seeds/                         # Idempotent reference seed (Categories, Rules, SLA P1–P4)
│   ├── scripts/                       # DB commands, benchmarks, availability monitor, Windows supervisor
│   ├── tests/                         # Unit, API, and isolated MySQL integration tests
│   └── private-uploads/               # Private attachment storage (never exposed statically)
├── e2e/                               # Playwright browser contract & regression suites
├── docs/                              # Architecture, API/DB specs, maintenance plan & phase reports
├── Diagrams/                          # Sơ đồ thiết kế gốc (Read-only)
├── Wireframe/                         # 7 ảnh wireframe gốc (Read-only)
├── knexfile.js                        # Multi-environment Knex config with strict targetPolicy guard
├── package.json                       # Scripts & dependencies
└── vite.config.js                     # Vite config with private-upload/backend deny rules
```

---

## 3. Tính năng Cốt lõi & Nâng cao

- **Auto-Triage Engine v2 (Deterministic & Explainable):**
  - Chuẩn hóa tiếng Việt NFD (`đ → d`), tách trường `title`/`description`, khớp cụm từ theo ranh giới từ (`exact`), từ điển đồng nghĩa hẹp (`alias`), khớp gần đúng có giới hạn ngân sách (`fuzzy` Levenshtein, không tự nâng `P1` từ fuzzy), lọc phủ định trực tiếp (`không bị`, `không còn`, `chưa`, `đã hết`) và lưu snapshot `priority_evidence` JSON v2.
- **Dry-Run Triage Simulator & Smart IT Copilot (`POST /api/v1/triage/simulate`):**
  - Chẩn đoán nhanh bước 1 (First-Aid Runbook) ngay trong khung chat nổi ở góc màn hình, xem trước `P1`–`P4`, SLA deadline, đội xử lý dự kiến, đề xuất phân rã đa nhóm và chuyển nội dung sang form tạo ticket.
- **Specialty Routing & Multi-Unit Subtasks (`ticket_tasks`):**
  - Tự động định tuyến theo danh mục/từ khóa về 4 nhóm (`NETWORK`, `APPLICATION_LMS`, `HARDWARE_ONSITE`, `ACCOUNT_ACCESS`), chọn KTV ít việc nhất (`least_open_then_oldest_assignment`).
  - Hỗ trợ **1-click Auto-Decompose (`POST /api/v1/tickets/:id/tasks/auto-decompose`)** tự bóc tách sự cố đa chuyên môn thành các subtask giao cho từng nhóm và khóa không cho đóng ticket cha khi còn subtask chưa hoàn tất (`409 OPEN_SUBTASKS_REMAIN`).
- **Luồng 5 Trạng thái & Tạm dừng SLA thông minh (`PENDING_USER`):**
  - Hỗ trợ `OPEN → IN_PROGRESS ↔ PENDING_USER → RESOLVED → CLOSED` (cùng `REOPEN` khi có lý do), tạo ticket idempotent qua `request_id` (UUID v4), và tự động cộng bù thời gian chờ người dùng vào `resolution_deadline_at` (`sla_paused_seconds`).
- **Outage Hotspot Detector (`GET /api/v1/analytics/hotspots`) & Analytics:**
  - Phát hiện cụm sự cố diện rộng từ nhiều người dùng theo thời gian thực trên Admin Dashboard, kèm thống kê SQL MTTA (ACK), First Response, MTTR và SLA compliance.

---

## 4. Cài đặt và Chạy cục bộ (Local Setup)

### Yêu cầu tiên quyết:
- **Node.js**: >= 20.x (Khuyên dùng Node 24.x)
- **MySQL**: 8.x (Cổng mặc định: 3306)

### Các bước cài đặt:
1. Cài đặt dependencies:
   ```powershell
   npm install
   ```
2. Cấu hình file môi trường:
   - Copy `.env.example` thành `.env`.
   - Cập nhật thông tin MySQL (`DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_MIGRATION_USER`, `DB_MIGRATION_PASSWORD`) và xác minh `DB_NAME=smart_it_helpdesk_new_dev`, `DB_TEST_NAME=smart_it_helpdesk_new_test`.
   - Thêm Google OAuth Client ID & Secret (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) và `SESSION_SECRET` (>= 32 ký tự).
3. Chạy migrations & seed (sau khi kiểm tra danh tính database):
   ```powershell
   npm.cmd run db:check
   npm.cmd run db:migrate
   npm.cmd run db:seed
   ```
4. Khởi chạy ứng dụng:
   - Khởi chạy cả Frontend và Backend song song:
     ```powershell
     npm.cmd run dev
     ```
   - Chạy độc lập:
     - Backend: `npm.cmd run dev:server` (Cổng `5000`)
     - Frontend: `npm.cmd run dev:client` (Cổng `5173`)
     - Backend kèm SLA worker: `npm.cmd run start:with-sla`
     - SLA worker độc lập: `npm.cmd run worker:sla`
     - Email outbox worker (chỉ khi đã cấu hình SMTP): `npm.cmd run worker:email`
5. Chạy kiểm thử:
   ```powershell
   $env:NODE_ENV = 'test'
   npm.cmd test
   npm.cmd run test:frontend -- --maxWorkers=2
   npm.cmd run build
   ```
   - Browser suites (dùng synthetic API fixtures): `npm.cmd run test:browser`, `npm.cmd run test:browser:routing`, `npm.cmd run test:browser:production`.
   - Integration tests (`npm.cmd run test:integration`) chỉ chạy trên `smart_it_helpdesk_new_test` hoặc dịch vụ MySQL cô lập trong GitHub Actions CI, tuyệt đối không chạy trên database development.

---

## 5. Tài khoản, Bảo mật & Tài liệu Tham chiếu

- Ba vai trò: `ADMIN`, `IT_AGENT`, `END_USER` (cấu hình allowlist trong `.env` / trang `/users`, gắn `google_sub` sau callback OIDC hợp lệ).
- Tài liệu chi tiết:
  - [Kiến trúc hệ thống](docs/ARCHITECTURE.md) & [Kế hoạch bảo trì & mở rộng](docs/MAINTENANCE_AND_EXPANSION_PLAN.md)
  - [Đặc tả API](docs/API_SPEC.md) & [Thiết kế CSDL](docs/DATABASE_DESIGN.md)
  - [Auto-Triage v2 Spec](docs/AUTO_TRIAGE_V2_SPEC.md) & [Ticket Routing Spec](docs/TICKET_ROUTING_SPEC.md)
  - [Hướng dẫn Deploy](docs/DEPLOYMENT_GUIDE.md)