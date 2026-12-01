# SMART IT HELPDESK — Tổng hợp dự án

**Ngày tổng hợp:** 01/12/2026 (Asia/Bangkok)  
**Workspace:** `D:\Smart IT Helpdesk`  
**Trạng thái tổng thể:** **PARTIAL — lõi MVP ba trạng thái đã triển khai; phân tuyến đã bật trong môi trường phát triển local; chưa nghiệm thu trọn vẹn trên source hiện tại hoặc production.**

> Tài liệu này gom bối cảnh, thiết kế, tính năng, dữ liệu, vận hành và bằng chứng dự án vào một nơi để đọc hoặc bàn giao. Các báo cáo chi tiết hiện có vẫn được giữ nguyên. Bản tổng hợp dựa trên source/worktree được kiểm tra ngày 01/12 và bằng chứng gần nhất được ghi tới 26/11/2026; không chạy test, migration, seed hoặc truy vấn ghi dữ liệu để lập tài liệu. PASS trong một bảng luôn chỉ đúng phạm vi và mốc đã ghi, không tự suy rộng sang source mới hơn.

## 1. Tóm tắt điều hành

Smart IT Helpdesk là ứng dụng hỗ trợ người dùng báo sự cố CNTT, tự gán mức ưu tiên, theo dõi SLA, phân công nhân viên IT, trao đổi, lưu tệp và xem báo cáo. Đề tài nghiên cứu tập trung vào **Reliability Engineering in Networked User Systems** và **Error Prevention Strategies**.

| Khu vực | Hiện trạng đã biết | Trạng thái |
|---|---|---|
| Nền tảng | React/Vite, Express/Knex, MySQL 8; ba vai trò; Google OIDC; dữ liệu một tổ chức | Đã triển khai |
| Ticket MVP | Tạo, tìm/lọc/phân trang, hội thoại công khai/nội bộ, tệp riêng tư, giao việc, ACK, lịch sử và luồng `OPEN → IN_PROGRESS → RESOLVED` | Đã triển khai; luồng Google thật ba vai trò đã được quan sát ngày 25/11 |
| Priority/SLA | Rule-based P1–P4, lưu bằng chứng và snapshot deadline; worker cảnh báo breach có chống trùng | Đã triển khai; SMTP thật và uptime dài hạn chưa xác nhận |
| Phân tuyến | Bốn nhóm hỗ trợ, cấu hình tuyến theo category/keyword, tự phân công theo tải; migration số 7 và cờ local đã bật ngày 26/11 | Đã bật ở development; chỉ có 5 hồ sơ agent tổng hợp, chưa đăng nhập Google |
| Bảo mật và ổn định local | Bản sửa quyền phục vụ file của Vite, seed P1–P4, phân trang/query server-side và bộ browser đã có trong working tree | Đã sửa trong source local; chưa có CI mới chứng minh toàn bộ source sau sửa |
| Workflow năm trạng thái | Tài liệu và service dự thảo cho `PENDING_USER`/`CLOSED`; migration ở ngoài vùng Knex chạy | Chưa bật; chủ dự án đã chọn giữ ba trạng thái |
| Auto-Triage v2 / AI | Đặc tả, ma trận kiểm thử và thiết kế fallback AI | Mới ở mức thiết kế; không có LLM chạy trong ứng dụng |
| GitHub | Local HEAD `505baa8`; `main` theo lần audit 26/11 là `396ffa7`; nhiều thay đổi local chưa commit | Cần rà trạng thái remote hiện tại trước khi phát hành |
| Triển khai public | Có hướng dẫn lựa chọn topology và các điều kiện kỹ thuật | Chưa tạo hạ tầng, chưa deploy |

Kết luận thực tế: **MVP ba trạng thái có thể thực hiện luồng cốt lõi và đã có một phiên nghiệm thu thủ công bằng Google thật. Phân tuyến đã có schema/cấu hình trong máy phát triển. Tuy nhiên, source đang có nhiều thay đổi chưa commit, CI của phiên bản local mới chưa chạy, E2E Google của routing chưa hoàn tất, SMTP chưa cấu hình và production chưa sẵn sàng.**

## 2. Mục tiêu, phạm vi và quyết định đã chốt

### Mục tiêu nghiệp vụ

Người dùng mô tả tiêu đề, tác động, danh mục và nội dung sự cố; có thể đính kèm ảnh. Hệ thống lưu ticket, quyết định ưu tiên tự động, chụp deadline SLA, thông báo đội kỹ thuật, theo dõi quá trình xử lý, duy trì lịch sử và tạo chỉ số vận hành.

### Phạm vi

- Ứng dụng **một tổ chức**; không phải SaaS đa tenant.
- Ba vai trò: `ADMIN`, `IT_AGENT`, `END_USER`.
- Google OpenID Connect là phương thức đăng nhập; không lưu mật khẩu người dùng.
- Ưu tiên vận hành là `P1` đến `P4`; `URGENT`/`NORMAL` chỉ được giữ cho tương thích dữ liệu cũ.
- MVP giữ ba trạng thái: `OPEN`, `IN_PROGRESS`, `RESOLVED`.
- SLA dùng phút lịch theo cấu hình hiện tại. Deadline là snapshot của ticket; đổi policy không tự sửa deadline đã tạo.
- Không dùng LLM để quyết định priority; không thực hiện thanh toán, native mobile hoặc microservices.

### Mâu thuẫn tài liệu gốc đã giải quyết

| Tài liệu cũ | Quyết định của MVP |
|---|---|
| ERD có bốn role và cột mật khẩu | Dùng ba role và Google OIDC |
| ERD có năm ticket states | Dùng ba trạng thái được duyệt |
| ERD có password hash/local login | Không lưu mật khẩu, không xin mật khẩu Google |
| Sơ đồ SaaS có organizations/memberships/tenant scope | Dùng ứng dụng đơn tổ chức |
| Sơ đồ priority hai mức hoặc wireframe/ERD không đồng nhất | Dùng P1–P4 trong logic/API/UI |
| Gợi ý đặt source dưới thư mục con `smart-it-helpdesk/` | Toàn bộ source đặt tại project root hiện tại |

Đề xuất thêm `PENDING_USER` và `CLOSED` nằm trong [state machine proposal](docs/TICKET_STATE_MACHINE.md), nhưng chưa được kích hoạt. Migration draft nằm ở `server/migrations-pending/`, ngoài thư mục Knex. Analytics, API docs và runtime chính vẫn phản ánh contract ba trạng thái.

## 3. Tài liệu thiết kế gốc

Các thư mục dưới đây được bảo toàn, chỉ đọc:

### Diagrams (5 tệp)

- `Diagrams/Functional.png`
- `Diagrams/Non-Functional.png`
- `Diagrams/Use Case.png`
- `Diagrams/Smart_IT_Helpdesk_ERD.puml`
- `Diagrams/Smart_IT_Helpdesk_SaaS_PROPOSED.puml`

### Wireframe (7 ảnh JPG gốc)

| Màn hình | Tệp trong `Wireframe/` | Mục đích |
|---|---|---|
| 01 | `1791984801876_521214220891521771_521214220891521771_9885f96fbcf847753292da33e71705db.jpg` | Đăng nhập |
| 02 | `1791984953566_521214220891521771_521214220891521771_49f6a9e4e391115747793a0fa89a546d.jpg` | Tạo yêu cầu hỗ trợ |
| 03 | `1791985471445_521214220891521771_521214220891521771_7e1fffe1e26b3700b14d8b065806678b.jpg` | Kanban ba cột |
| 04 | `1791985886780_521214220891521771_521214220891521771_b8b66d315010cf814337d8c47e5fc087.jpg` | Chi tiết ticket/SLA |
| 05 | `1791986159563_521214220891521771_521214220891521771_d175ffb4b10256f8775a5010e50f5fdc.jpg` | Dashboard |
| 06 | `1791986296193_521214220891521771_521214220891521771_6a4d9f489bd7328b27f6346ec969fcdb.jpg` | Danh sách rule |
| 07 | `1791986298736_521214220891521771_521214220891521771_8d08755335cd2561db194ce9a91c99e4.jpg` | Dialog tạo/sửa rule |

Bảng mô tả bố cục đầy đủ nằm trong [wireframes_mapping.md](docs/references/wireframes_mapping.md). Không tạo ảnh wireframe thay thế. Khác biệt có chủ đích là thay email/mật khẩu giả bằng Google, thêm trường category cần cho dữ liệu, và xếp lại bố cục trên màn hình nhỏ.

## 4. Kiến trúc và cấu trúc repository

```mermaid
flowchart LR
  B[Trình duyệt React/Vite] -->|HTTPS hoặc local HTTP, cookie session + CSRF| A[Express REST API]
  A --> O[Google OIDC]
  A --> K[Knex/mysql2]
  K --> M[(MySQL 8)]
  A --> U[Ảnh private ngoài vùng public]
  A --> N[Notifications + email outbox]
  W[SLA worker] --> M
  E[Email worker, chỉ khi có SMTP] --> N
  M --> D[Dashboard SQL aggregation]
```

- **Client:** React 18, Vite, JSX, Tailwind CSS, React Router, Lucide React, Recharts, API client dùng Fetch và gửi cookie phiên.
- **Server:** Node.js, Express, Knex, mysql2; auth/user, tickets, rules/SLA, routing, notifications, analytics và health/readiness routes.
- **Database:** MySQL 8.x, session store MySQL; DDL qua migration có version.
- **Workers:** SLA breach worker; email outbox worker khi có SMTP; Windows supervisor và công cụ theo dõi availability.
- **Security boundary:** server/database quyết định quyền. Ẩn nút trong React chỉ là UX. Route phải đọc active user/role hiện hành từ DB, kiểm tra object scope và bảo vệ tải attachment.

### Thư mục chính

    D:\Smart IT Helpdesk
    ├─ src/                         React UI, API client, màn hình/feature
    ├─ server/
    │  ├─ src/                      Express, cấu hình DB, routes, services, workers
    │  ├─ migrations/               Migration Knex đang hoạt động
    │  ├─ migrations-pending/       Draft migration không được Knex tự tìm
    │  ├─ seeds/                    Dữ liệu tham chiếu
    │  ├─ scripts/                  Lệnh DB, benchmark, routing, vận hành
    │  ├─ tests/                    Unit, API, MySQL integration
    │  └─ private-uploads/           Ảnh người dùng, không được public static
    ├─ e2e/                         Playwright preview/production/contract
    ├─ docs/                        Spec, API, DB, reports, screenshots, plans
    ├─ Diagrams/                    Tài liệu gốc, giữ nguyên
    └─ Wireframe/                   Ảnh gốc, giữ nguyên

Entry points: `src/main.jsx → src/App.jsx`; `server/src/index.js → server/src/app.js`; DB config tại `knexfile.js`.

## 5. Tính năng nghiệp vụ

### 5.1 Đăng nhập, người dùng và quyền

- Google Authorization Code Flow, PKCE, state, nonce, ID token verification và verified email.
- Người dùng phải có trong allowlist. Google `sub` gắn với user khi đăng nhập thành công; role/is_active lấy từ MySQL.
- Server session lưu MySQL; xoay session sau login; logout hủy phiên.
- Admin quản lý người dùng, vai trò, trạng thái active; API không cho Admin tự khóa/đổi vai trò chính mình.
- Các kiểm soát đã có trong app: HttpOnly cookie, Secure khi production, SameSite, CSRF token và Origin guard cho mutation, Helmet, CORS, rate limit và lỗi đã lọc.
- Google thật đã được dùng cho ba role trong phiên nghiệm thu 25/11; không phải mọi nhánh RBAC hoặc routing đều đã được kiểm tra bằng từng tài khoản.

### 5.2 Tạo ticket và Rule-Based Priority

Form gồm title, impact (`individual`, `department`, `organization`), category, description và ảnh tùy chọn. API kiểm tra trường; transaction lưu ticket, priority, SLA deadline, history, audit và notification.

Engine hiện hành:

1. Chuẩn hóa Unicode, bỏ dấu tổ hợp, chuyển `đ → d`, chữ thường, chuẩn dấu cách/dấu câu.
2. Khớp cụm từ theo ranh giới từ, không nối title với description.
3. Chỉ xét rule active; P1 có độ ưu tiên cao nhất, chọn mức khớp mạnh nhất.
4. Impact toàn tổ chức tự động cho P1.
5. Không có rule match mặc định P3.
6. Snapshot kết quả và bằng chứng được lưu cùng ticket; sửa rule về sau không đổi ticket cũ.

Hotfix local có chặn một số phủ định trực tiếp (`không bị`, `không còn`, `chưa`, `đã hết`). Đây không phải hiểu ngôn ngữ tổng quát. Alias, fuzzy matching, evidence v2 và đánh giá độ không chắc chắn nằm trong [AUTO_TRIAGE_V2_SPEC.md](docs/AUTO_TRIAGE_V2_SPEC.md), chưa triển khai. LLM không chạy.

### 5.3 Lifecycle ba trạng thái

| Chuyển đổi | Quyền hiện hành | Tác động |
|---|---|---|
| Tạo → `OPEN` | User active có thể gửi | Ghi ticket, priority/SLA snapshot, history, audit và thông báo |
| `OPEN → IN_PROGRESS` | Nhân viên được phép xử lý / Admin theo policy | Tăng version, ghi history |
| `IN_PROGRESS → RESOLVED` | Nhân viên được phép xử lý / Admin theo policy | Ghi `resolved_at`, tăng version và history |

ACK (`acknowledged_at`) là sự kiện riêng, không đồng nghĩa với public reply. Public first response (`first_response_at`) được dùng riêng trong analytics/SLA. History ghi actor/time/old/new; status/assignment/ACK dùng transaction, row lock hoặc version checks theo endpoint. Internal notes có `visibility=internal`; PR #2 bổ sung lọc cả event metadata liên quan để người gửi không nhìn thấy note nội bộ.

Các thao tác yêu cầu user thêm thông tin, reporter confirm/reopen, đóng ticket, mandatory resolution summary và state `PENDING_USER/CLOSED` vẫn là workflow draft, không phải API đang bật.

### 5.4 Phân tuyến theo nhóm (đã bật local)

Migration `20261125000007_add_ticket_routing.js` thêm bảng:

- `routing_settings`
- `support_units`
- `support_unit_memberships`
- `category_unit_routes`

Và các trường nullable `tickets.owner_unit_id`, `routing_status`, `routing_evidence`. Phân tuyến là chiều dữ liệu riêng, không thay ba ticket states.

Bốn nhóm mặc định: `NETWORK`, `APPLICATION_LMS`, `HARDWARE_ONSITE`, `ACCOUNT_ACCESS`. Khi route/category/keyword không đủ rõ hoặc có nhiều nhóm trùng, trạng thái routing có thể là `REVIEW_REQUIRED`; khi không có người đủ điều kiện/tải còn chỗ thì `TEAM_QUEUE`. Người nhận tự động chọn theo tải mở thấp nhất; giới hạn mặc định là 10 ticket mở/người. IT_AGENT có thể khai báo availability; Admin quản lý membership, route, capacity và reassignment có lý do. Agent đọc hàng đợi chung nhưng chỉ xử lý ticket trong nhóm/quyền được giao; ticket lịch sử chưa có routing giữ hành vi cũ cho tới khi được Admin chuyển tuyến.

Ngày 26/11, sau phê duyệt, migration chạy trên đúng development database và migration account; trước đó đã tạo backup. Sau đó tạo bốn group, bốn category route, năm membership và năm hồ sơ `[TEST]` agent, local flag bật. Không giả lập Google identity, mật khẩu hoặc session cho các agent đó. Báo cáo ghi 86 hàng cũ và file upload cũ được đối chiếu không đổi. Routing local được preview read-only 6/6; các ca chia tải dùng bộ đếm tải mô phỏng, không tương đương với việc tạo hai ticket thật qua UI. Google E2E từng agent theo nhóm vẫn cần account thật.

Chi tiết API/quy tắc/rollout: [TICKET_ROUTING_SPEC.md](docs/TICKET_ROUTING_SPEC.md), [báo cáo routing](docs/phase-reports/TICKET-ROUTING-2026-11-25.md), [thiết lập local](docs/phase-reports/LOCAL-ROUTING-TEST-AGENTS-2026-11-26.md).

### 5.5 Tệp đính kèm, thông báo và SLA

- PNG/JPEG/WebP, tối đa 10 MB; kiểm tra content signature, tên nội bộ ngẫu nhiên, metadata tệp lưu MySQL.
- File nằm ở `server/private-uploads/`; download qua API kiểm quyền, trả attachment/nosniff. Vite local source đã có allowlist chặn truy cập backend/backup.
- In-app notifications: tạo ticket, giao việc, phản hồi và breach; lưu MySQL, unread count, mark-read, mở ticket tương ứng. SLA dedup bằng khóa duy nhất.
- Ticket tạo deadline response và resolution theo chính sách P1–P4 tại thời điểm tạo. P1 response/resolution trong bằng chứng 25/11 là 15/120 phút.
- Worker quét breach, ghi notification/outbox trong transaction, retry lỗi; cần chỉ chạy một worker hoặc supervisor hợp lệ.
- Email outbox dùng lease/retry. SMTP provider thật chưa cấu hình/được nghiệm thu; `sent` chỉ xác nhận SMTP chấp nhận message, không chứng minh email vào inbox.
- Không tự tạm dừng/reset deadline khi ticket chờ người dùng hoặc reopen; trạng thái năm bước chưa bật.

### 5.6 Analytics

Dashboard gọi aggregation SQL, không tính từ một page ticket. API cung cấp tổng, ticket/ngày, category, priority, SLA, MTTA/first-response/MTTR.

- MTTA đo từ tạo ticket đến ACK tường minh.
- First response đo public response đầu tiên của staff.
- MTTR hiện dựa trên `resolved_at`.
- SLA compliance mẫu số/tử số và điều kiện giải quyết được ghi trong API spec; khi không có mẫu thì average/rate có thể là `null`.
- API Analytics là Admin-only; End-user và IT_AGENT không xem dữ liệu tổng quản trị.

## 6. Giao diện và 7 màn hình

| Màn hình | Tính năng |
|---|---|
| Login | Layout hai cột gần wireframe, thông tin trợ giúp và Google Sign-In |
| Create Ticket | Form, impact/category, validation, chọn/dán/kéo ảnh và preview |
| Kanban | Ba cột trạng thái, tìm kiếm/lọc/sắp xếp, trang hóa, priority, assignee, SLA |
| Ticket Detail | Mô tả, attachment, public/internal conversation, history, status/assignment, SLA, routing info |
| Dashboard | KPI, bộ lọc ngày, biểu đồ theo ngày, phân bố category/priority |
| Rule List | Search, active toggle, add/edit/delete, quản trị SLA |
| Rule Dialog | Keyword, priority P1–P4, trạng thái active, validation và save/cancel |

Preview với dữ liệu mẫu được gắn nhãn và chỉ chạy ở development. Production build không được mở preview khi chưa có session. Responsive/browser evidence cũ đã kiểm các chiều rộng 1440, 1280, 950, 768 và 390 px; không có chứng nhận WCAG đầy đủ hoặc pixel-diff định lượng.

## 7. Database và dữ liệu

### Target và tài khoản

- Development: `smart_it_helpdesk_new_dev`, runtime `sih_new_app@127.0.0.1`, migration account riêng.
- Test: `smart_it_helpdesk_new_test`, runtime `sih_new_test@127.0.0.1`, migration account riêng.
- Schema lịch sử `smart_it_helpdesk_dev`/`smart_it_helpdesk_test` ở ngoài phạm vi.
- `targetPolicy.js` chặn schema/account/purpose không đúng. Knex đặt MySQL session timezone UTC.

### Bảng chính

`users`, `sessions`, `categories`, `tickets`, `ticket_comments`, `ticket_attachments`, `ticket_history`, `priority_rules`, `sla_policies`, `notifications`, `audit_logs`, `email_outbox`, cùng bốn bảng routing đã liệt kê trên. Foreign keys, unique constraints, indexes, transactions và version field được dùng tùy theo luồng.

| Migration đang áp dụng trên local dev | Thay đổi |
|---|---|
| `20261110000001_create_initial_schema.js` | Bảng nghiệp vụ MVP, FK và index |
| `20261111000002_add_sessions_and_evidence.js` | MySQL sessions và priority evidence |
| `20261112000003_expand_priority_levels.js` | P1–P4 và bảo toàn legacy levels |
| `20261116000004_unique_rule_keyword.js` | Unique normalized keyword |
| `20261116000005_acknowledged_at.js` | Thời điểm ACK tường minh |
| `20261116000006_email_outbox.js` | Outbox email bền vững |
| `20261125000007_add_ticket_routing.js` | Routing settings/units/memberships/category routes, nullable fields |

Local schema status ghi nhận ngày 26/11: **18 bảng, 7 migrations, 8 users (trong đó có 5 TEST agents), 2 tickets, 4 categories, 4 SLA policies, 4 groups, 5 memberships, 4 category routes**. Đây là mốc báo cáo, không phải truy vấn được chạy ngày 01/12. Migration năm trạng thái không được áp dụng.

### Giới hạn an toàn dữ liệu

Migration DDL có thể implicit commit; schema thay đổi chỉ khi được phê duyệt, target/account xác minh và có phương án forward recovery. Không dùng destructive fixtures trên local dev. Backup local tạo cho routing ngày 26/11 nằm trong vùng Git ignore; báo cáo đã đối chiếu dữ liệu cũ nhưng backup chưa được restore kiểm tra tại local.

## 8. API tổng quan

Base path: `/api/v1`. Tất cả route nghiệp vụ yêu cầu session thật và backend permission checks.

| Nhóm | Endpoint tiêu biểu | Quyền / mục đích |
|---|---|---|
| System | `GET /health`, `GET /ready` | Liveness và readiness có kiểm MySQL |
| Auth | `GET /auth/google`, callback, `GET /auth/me`, `GET /auth/csrf`, `POST /auth/logout` | Google OIDC, session, CSRF |
| Tickets | `GET/POST /tickets`, `GET /tickets/:id`, `PATCH /tickets/:id/status`, `PATCH /tickets/:id/assign`, `POST /tickets/:id/acknowledge` | CRUD cốt lõi, page/search/filter/sort, lifecycle |
| Comments/files | `GET/POST /tickets/:id/comments`, `POST /tickets/:id/attachments`, `GET /tickets/:id/attachments/:attachmentId` | Public/internal note và attachment có quyền |
| Rules/SLA | `GET/POST/PATCH/DELETE /rules`, `GET /sla/policies`, `PUT /sla/policies/:priority` | Admin quản lý rule/policy |
| Notification | `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all` | Mỗi người chỉ thao tác notification của mình |
| Analytics | `GET /analytics/summary`, `daily`, `categories`, `priorities` | Admin-only SQL aggregates |
| Users | `GET/POST /users`, `PATCH /users/:id` | Admin allowlist/role/active |
| Routing | `/routing/capabilities`, `settings`, `units`, `me`, `availability`; `PATCH /tickets/:id/routing` | Quyền theo Admin, membership, group và assignee |

Chi tiết request/response, validation và lỗi: [API_SPEC.md](docs/API_SPEC.md), [TICKET_ROUTING_SPEC.md](docs/TICKET_ROUTING_SPEC.md). Các API năm trạng thái trong workflow proposal chưa được xem là contract runtime.

## 9. Bảo mật và tính tin cậy

- OIDC không tự cài vai trò; allowlist và trạng thái active nằm trong MySQL.
- Server kiểm tra IDOR cho ticket/comment/file; nội dung nội bộ được lọc trong list/detail/history theo role và routing permission.
- Session/cookie, CSRF, Origin, security headers, request limits, validation, parameterized queries, error sanitization.
- DB target allowlist kiểm `DATABASE()`, `CURRENT_USER()`, schema và account purpose. Runtime và migration credential tách riêng.
- Ticket create và các thao tác quan trọng dùng transactions; lock/version chống ghi đồng thời ở các endpoint hỗ trợ.
- Vite dev server mới được giới hạn file access để private upload, backup, env, backend, git và CI evidence không được phục vụ như frontend. Đây là sửa local theo báo cáo 26/11, CI commit mới chưa xác nhận.
- Health/readiness, structured error logs, SLA retry/backoff, email outbox và supervisor hỗ trợ phát hiện/lặp lại tác vụ an toàn.
- Không có bằng chứng production hardening hoàn tất, backup restore toàn ứng dụng/ảnh đã chạy, hay 99% uptime đã đo đủ kỳ.

## 10. Kiểm thử và bằng chứng theo mốc

Các nhóm dưới đây không được cộng thành một lần test duy nhất. Mỗi kết quả gắn với source/môi trường của báo cáo đó.

| Mốc | Bằng chứng | Phạm vi |
|---|---|---|
| 25/11 — Google thật | **PASS** cho kịch bản quan sát ba role trên Edge: END_USER tạo ticket/ảnh; cross-ticket 404; non-admin user-management 403; IT_AGENT assign, ACK, reply, resolve; Admin xem rules/SLA/dashboard; restart API giữ session/data; reporter xem public reply/ảnh. | Ticket tổng hợp được giữ lại; không chỉnh rule/SLA/user; không chứng minh mọi nhánh quyền hoặc routing từng agent. |
| PR #7 — MySQL CI, 26/11 audit | **19/19 integration**; migration sáu→bảy; routing transactions/concurrency; restore hash schema/rows **18 bảng** trên 2 disposable MySQL services. | Bản CI được báo cáo tại commit cũ; không chứng minh sửa local F1–F5 sau đó. |
| Source-only local stabilization 26/11 | Backend **45/45**, frontend **24/24**, Playwright **28/28**, production build PASS; YAML/syntax/scoped checks PASS. | Backend DB-enabled tests dùng DB port không hoạt động hoặc guard; không ghi vào MySQL local. Không có CI mới cho source này. |
| Local routing setup 26/11 | Unit routing/target policy **7/7**, read-only routing preview **6/6**, readiness/frontend HTTP 200, unauthenticated routing/users 401. | Chưa tạo ticket HTTP để chứng minh Google routing; counter load trong preview là mô phỏng. |
| PR #2 CI 25/11 | CI hai job PASS; MySQL integration ban đầu **9/9**, không skip. | Checkpoint trước routing, browser source mới và các local fixes tiếp theo. |
| Workflow five-state | Unit, frontend, Edge contract và build PASS ở checkpoint trước đây. MySQL integration được skip có chủ đích. | Chỉ test proposal; API/migration năm trạng thái chưa bật. |

Tài liệu bằng chứng đầy đủ: [Real Google acceptance](docs/phase-reports/REAL-GOOGLE-ACCEPTANCE-2026-11-25.md), [stability fixes](docs/phase-reports/MVP-STABILITY-FIXES-2026-11-26.md), [local routing setup](docs/phase-reports/LOCAL-ROUTING-TEST-AGENTS-2026-11-26.md), [CI recovery/restore](docs/phase-reports/CI-RECOVERY-LOAD-REHEARSAL-2026-11-25.md), [routing report](docs/phase-reports/TICKET-ROUTING-2026-11-25.md).

## 11. Git, publication và source hiện hành

Ngày 01/12, worktree đang ở branch `fix/security-ci-hardening`, HEAD `505baa8`. Theo snapshot remote trong lần audit 26/11: `main` là `396ffa7`; PR #2 (security/CI) mở, PR #3–#7 là các draft/feature publications được báo cáo ở các SHA khác nhau. **Trạng thái GitHub sau 26/11 chưa được xác minh trong lượt tổng hợp này.**

Working tree có nhiều thay đổi tracked và untracked: README/docs, CI, Vite, backend ticket/routing/pagination/seed, UI, test suites, screenshot và các kế hoạch/deferred modules. Một số thay đổi liên quan routing đã được chạy trên local; một số sửa ổn định khác chỉ được kiểm chứng từ source snapshot. Do đó:

- Không dùng một lệnh add toàn bộ để phát hành; rà riêng từng nhóm thay đổi.
- Không xem local code là nội dung của `main` hoặc một PR nếu chưa kiểm tra branch/diff hiện tại.
- Các báo cáo cũ có checkpoint khác nhau; ngày và SHA của báo cáo là một phần của bằng chứng.
- Không có commit/push/merge/deploy được thực hiện bởi việc tạo file tổng hợp này.

## 12. Hướng dẫn chạy và kiểm tra local

Yêu cầu Node/npm tương thích dependency lockfile, MySQL dự án và biến môi trường local. Không đưa giá trị `.env` vào tài liệu này.

    # Cài dependency nếu cần
    npm.cmd ci

    # Kiểm tra target development/test (lệnh check chỉ đọc danh tính)
    npm.cmd run db:check
    npm.cmd run db:check:test

    # Chạy UI/API cùng lúc
    npm.cmd run dev

    # Các lệnh kiểm tra source
    $env:NODE_ENV = 'test'
    npm.cmd test
    npm.cmd run test:frontend
    npm.cmd run build

`npm run dev` có thể cần DB/API environment hợp lệ để frontend hiển thị dữ liệu thật. Migrate/seed hoặc integration fixture có ghi dữ liệu chỉ chạy sau khi xác nhận schema, account, backup và phê duyệt môi trường cụ thể. `worker:sla` và `worker:email` là process có thể ghi notification/outbox; chỉ chạy đúng cấu hình, một instance và policy vận hành. Không chạy lệnh cleanup với `--apply` nếu chưa được duyệt.

## 13. Việc còn lại theo mức ưu tiên

### P0 — Trước khi gọi source hiện tại là release ổn định

1. Rà status remote/PR và diff local mới nhất; xác định commit cơ sở và nhóm source sẽ phát hành.
2. Chạy CI đủ unit, frontend, build, MySQL integration và browser regression trên đúng commit đã chọn.
3. Kiểm tra sau cải tiến rằng Vite deny/allowlist, pagination/search, P1–P4 fresh install và mobile keyboard menu giữ PASS.
4. Chạy acceptance routing qua Google thật với thành viên IT_AGENT có Google identity và membership hợp lệ; xác minh phân nhóm, quyền ngoài nhóm và workload.
5. Xác nhận dữ liệu/cấu hình local và môi trường demo được bảo toàn qua restart; lưu evidence chỉ gồm dữ liệu được duyệt.

### P1 — Vận hành

- Cấu hình SMTP/provider và kiểm tra inbox delivery nếu email được đưa vào scope.
- Thu thập ít nhất kỳ quan sát availability đã định và độ phủ đủ trước khi kết luận uptime.
- Tạo chiến lược backup/restore cho MySQL **và** ảnh private, kiểm tra restore ở môi trường recovery tách biệt.
- Hoàn thiện production target/account allowlist, reverse proxy HTTPS, secure cookie/trust proxy, bind/network policy, durable uploads và giám sát worker. Production chưa được hỗ trợ an toàn chỉ bằng đổi `NODE_ENV`.

### P2 — Sau khi MVP ổn định

- Nếu chủ dự án muốn workflow năm trạng thái: duyệt scope, migration rollout/restore plan, chạy integration đúng test DB, rồi mới bật runtime.
- Review riêng Auto-Triage v2, privacy gate và AI fallback. Không gửi ticket thật ra external inference nếu chưa có chính sách dữ liệu/chấp thuận.
- Cải thiện kiểm chứng accessibility và visual fidelity; kiểm thử load với dữ liệu/cấu hình đại diện.

## 14. Tài liệu tham chiếu trong repository

| Chủ đề | Tài liệu |
|---|---|
| Yêu cầu gốc | [Codex.md](Codex.md), [AGENTS.md](AGENTS.md), [PROJECT_SPEC.md](docs/PROJECT_SPEC.md) |
| Architecture/database/API | [ARCHITECTURE.md](docs/ARCHITECTURE.md), [DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md), [API_SPEC.md](docs/API_SPEC.md) |
| Hướng dẫn dev/test | [README.md](README.md), [TEST_PLAN.md](docs/TEST_PLAN.md), [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) |
| Phân tuyến | [TICKET_ROUTING_SPEC.md](docs/TICKET_ROUTING_SPEC.md), [TICKET-ROUTING report](docs/phase-reports/TICKET-ROUTING-2026-11-25.md) |
| Workflow proposal | [TICKET_WORKFLOW_SPEC.md](docs/TICKET_WORKFLOW_SPEC.md), [ROLE_PERMISSION_MATRIX.md](docs/ROLE_PERMISSION_MATRIX.md), [TICKET_STATE_MACHINE.md](docs/TICKET_STATE_MACHINE.md) |
| Priority v2/AI | [AUTO_TRIAGE_V2_SPEC.md](docs/AUTO_TRIAGE_V2_SPEC.md), [AUTO_TRIAGE_TEST_MATRIX.md](docs/AUTO_TRIAGE_TEST_MATRIX.md), [AI_FALLBACK_DESIGN.md](docs/AI_FALLBACK_DESIGN.md) |
| Thiết kế UI | [FRONTEND_DESIGN_SYSTEM.md](docs/FRONTEND_DESIGN_SYSTEM.md), [wireframes_mapping.md](docs/references/wireframes_mapping.md), `docs/screenshots/` |
| Release/ops | [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md), [ISOLATION-PLAN.md](docs/database/ISOLATION-PLAN.md), [DAILY_PROGRESS.md](docs/DAILY_PROGRESS.md) |
| Báo cáo lịch sử | `docs/phase-reports/` — đọc theo ngày/SHA và giữ đúng phạm vi test của từng báo cáo |

**Đây là bản tổng hợp trạng thái và thiết kế, không phải chứng nhận production readiness.**
