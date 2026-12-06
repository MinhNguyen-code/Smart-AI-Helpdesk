# Đối soát Project Intelligence 2.0

03/12/2026. Nguồn: yêu cầu trực tiếp Intelligence Upgrade 2.0 và Master Specification 2.0. Không đổi production. Báo cáo triển khai cũ không chứng minh trạng thái production hiện tại.

## Giữ lại

Root duy nhất; mọi local diff/references; React/Express/MySQL monolith; Google OIDC/PKCE/session/approval; ba role; P1–P4 deterministic; SLA snapshots; transaction/version/history/audit/notification; privacy/CSRF/IDOR/private upload; UTC; PowerShell; DB test riêng; wireframe gốc; tests/bằng chứng thật; không commit/push/deploy khi chưa được phép. Bảo toàn source local portal/workspace, chat scope, email privacy, routing, theme và ticket work.

## Conflict register

| Nội dung cũ/xung đột | Quyết định hiện hành | Kết quả |
|---|---|---|
| AGENTS/Codex nói dự án mới, scaffold | Ứng dụng hiện hữu, kế thừa dirty tree theo yêu cầu mới | SUPERSEDED |
| Ticket-centric MVP, cấm advanced ITSM/LLM | Platform B00–B14 theo Master 2.0; AI hỗ trợ có fallback/human confirmation | SUPERSEDED |
| URGENT/NORMAL, bốn role/password/Laravel trong diagrams | P1–P4, ba role, Google OIDC, Node/Express; không sửa reference | RESOLVED |
| SaaS_PROPOSED.puml | Single organization, không tenant/billing/microservices | RESOLVED |
| Tên DB cũ không có new | Chỉ smart_it_helpdesk_new_dev/test theo targetPolicy và identity read; không chạm DB lịch sử | RESOLVED |
| Wireframe đường dẫn/tên logic cũ | File gốc Wireframe/, mapping riêng; không rename/move/placeholder | RESOLVED |
| Ba trạng thái vs proposal năm trạng thái | Source có cả hai, feature flag điều khiển; enum mở rộng không có nghĩa flag bật; không tự kích hoạt | RESOLVED |
| Proposal workflow nói SLA vẫn chạy khi chờ/mọi deadline không đổi | Source hiện có pause compensation PENDING_USER→IN_PROGRESS và migration 008; giữ logic/dữ liệu. Proposal cũ được đánh dấu historical | RESOLVED authority, bảo toàn hành vi |
| TICKET_WORKFLOW_SPEC nói six migrations, PR #2 open/patch chưa áp dụng | Snapshot proposal; source hiện đã tích hợp logic. Không dùng để tái áp patch hoặc rewrite router | SUPERSEDED snapshot |
| Role matrix không có routing, Admin xem tất cả records | Ticket scope kết hợp routing/workflow/current actor; ADMIN không mặc nhiên đọc DM riêng; conversation membership/assignee rechecked | RESOLVED |
| Architecture vẽ AuthProvider/interceptor và feature paths phẳng | App session state, explicit CSRF mutation; feature folders thực tế; bổ sung architecture | RESOLVED |
| AI_FALLBACK_DESIGN nói chưa có LLM/off | Job-queue proposal lịch sử; source có role copilot/Gemini/static fallback. Dynamic DB KB/B11 chưa hoàn thành | RESOLVED |
| Day 1–7 và daily reports lặp trạng thái | Giữ bằng chứng lịch sử; roadmap hiện hành PROJECT_SPEC §14; active status chỉ STATUS/HANDOFF | RESOLVED |
| Quyền deploy trong báo cáo cũ | Phiên hiện tại cấm production/push; chỉ sau owner nghiệm thu và duyệt release cụ thể | RESOLVED |
| Design doc chưa có Dark Mode | Light tokens + ThemeProvider/theme.css overrides là palette hiện tại; bổ sung note | RESOLVED |
| Source migrations 012–015 nhưng DB local chỉ 001–011 lúc tiếp nhận | B00 đã backup/apply đúng dev/test migration accounts, read-back đủ15 và dữ liệu cũ giữ nguyên; xem IMPLEMENTATION_STATUS | RESOLVED |

Chính sách owner 03/12/2026 thay READY_FOR_REVIEW/per-batch owner gate trong Master original bằng TECHNICALLY_ACCEPTED và PENDING_EXTERNAL_VERIFICATION theo ACCEPTANCE_CRITERIA. Product/release approval vẫn riêng.

Không còn xung đột chỉ dẫn cũ/mới chưa có cách xử lý. Thiếu triển khai/kiểm chứng là công việc mở, không lấp bằng claim hoàn thành.

## Ba tầng

| Tầng | Nơi lưu | Quy tắc |
|---|---|---|
| Core instructions | root AGENTS.md + nguyên tắc ổn định Codex.md | Đọc mỗi nhiệm vụ; không lưu nhật ký |
| Project intelligence | PROJECT_SPEC, ARCHITECTURE, domain/schema/API, TEST_PLAN, PERFORMANCE_BUDGET, ACCEPTANCE_CRITERIA | Đọc theo module, không nhân bản spec vào instructions |
| Active context | IMPLEMENTATION_STATUS + HANDOFF | Cập nhật sau batch, là trạng thái/next steps hiện hành |

Scan instructions trong workspace bỏ node_modules/.git chỉ thấy root AGENTS trước archive, không AGENTS.override/cấp thư mục hoặc .codex config local. Không sửa fallback/global config ngoài repo; host instructions và yêu cầu mới vẫn áp dụng theo thứ tự của host. Archive không là hướng dẫn làm việc.

## Bằng chứng tiếp nhận

Branch main, HEAD f807426, nhiều diff tracked/untracked có sẵn. Đã đọc core/spec/architecture, target policy, domain/role/workflow/routing, test plan, tokens/AI và phase reports 03/12 liên quan; xem đủ 7 wireframes, 3 PNG, 2 PUML, không sửa references. Source/config/schema/deployed artifact là bốn trạng thái riêng.

Read-only MySQL 8.4.13 localhost:3306: dev smart_it_helpdesk_new_dev/sih_new_app@127.0.0.1; test smart_it_helpdesk_new_test/sih_new_test@127.0.0.1. Cả hai 11 migrations, enum năm trạng thái; local routing=true/fiveStates=false. Gemini configured không là provider PASS. Tái lập: node work/intelligence-baseline.mjs.

Archive core/spec/AGENTS 1.0 byte-for-byte, hashes tại archive README. PROJECT_SPEC lưu nguyên yêu cầu Master 2.0 để chat mới không phụ thuộc attachment. Owner cho phép đối chiếu `chatgpt-conversation://6b10240f-a49c-83ec-aa73-2180f1836a08` khi thiếu quyết định; không coi chat cũ là quyền production mới.
