# Smart AI Helpdesk — Core Instructions

## Mục tiêu và tiếp nhận

- Root duy nhất: `D:\Smart IT Helpdesk`. Đây là ứng dụng hiện hữu, nâng cấp thành Intelligent IT Service Management & Diagnostic Platform; không scaffold lại hoặc tạo thư mục dự án lồng.
- Đọc `Codex.md` (Project Intelligence Core), `docs/IMPLEMENTATION_STATUS.md`, `docs/HANDOFF.md` trước làm việc. Từ đó chỉ đọc đặc tả/module cần thiết; không audit lại toàn repo mỗi batch.
- `docs/PROJECT_SPEC.md` là Master Specification 2.0 hiện hành. Module có trong spec không có nghĩa đã triển khai. Tài liệu archive/phase report/proposal chỉ là lịch sử; xem authority và conflict register trong Codex.md.

## Quy tắc bắt buộc

- Kế thừa mọi cải tiến hợp lệ và local diff. Kiểm `git status`; không reset/revert/stash/clean, không commit/push hoặc sửa repo/DB ngoài phạm vi.
- `Diagrams/` và `Wireframe/` là read-only. Kiểm reference liên quan trước thay UI/architecture; giữ nguyên tên/vị trí/nội dung; bảy wireframe gốc là visual reference chính, không tạo placeholder thay ảnh thật. Mâu thuẫn được ghi nhận, không tự sửa bản gốc.
- Giữ lightweight modular monolith React/Vite + Express + MySQL/Knex; tối ưu VM 2 vCPU/1 GB RAM, không dependency nặng/dịch vụ trả phí/microservices thiếu lý do thực tế.
- Bảo toàn ba role, Google OAuth, account approval, email privacy, routing/SLA, Ticket và Kanban riêng, role workspaces, chat có scope, public/internal boundaries và theme chung. Backend phải kiểm RBAC/IDOR/current actor; UI guard không thay authorization.
- CSRF/Origin cho write, validation, SQL parameters, size/time caps, private upload authorization. Không auth bypass runtime hoặc chạy code/command do người dùng/AI cung cấp.
- Không in/lưu/commit secrets, .env, API keys, token, credentials hoặc dữ liệu riêng vào tài liệu/log/test artifact. Media/file/password mặc định ở browser; chia sẻ cần lựa chọn rõ và cleanup tài nguyên.
- Useful First, User First, Quality First, Performance First, Privacy First, Real Functionality, AI Enhanced. Core phải hữu ích khi Gemini lỗi; không fake hardware, test, KPI hay hoàn thành công việc.

## Local First / Production After Approval

- Được chủ động code, chạy local, cài dependency cần thiết, test/demo và migrate **dev/test đã xác minh** theo yêu cầu chủ dự án hiện hành. Không hỏi lại các quyết định nhỏ đã được ủy quyền.
- Trước DB write kiểm host, DATABASE(), CURRENT_USER(), đúng runtime/migration account theo `server/src/db/targetPolicy.js`; schema local là `smart_it_helpdesk_new_dev` và `smart_it_helpdesk_new_test`. Không drop/reset/truncate DB; bảo toàn dữ liệu và migration đã áp dụng.
- Cấm deploy/SSH để sửa production, production DB/migration/restart, DNS/HTTPS/cloud config, push/release hoặc dịch vụ trả phí trong phạm vi hiện tại. Chỉ tiếp tục sau nghiệm thu localhost và cho phép cụ thể của chủ dự án; quyền cũ trong báo cáo không áp dụng tự động.

## Kiểm thử và checkpoint

- Chính sách tự chủ 03/12/2026: tự triển khai → targeted/API/DB/browser tests → review nghiệp vụ/UI/security/performance → sửa và retest → đối chiếu acceptance → nghiệm thu kỹ thuật → checkpoint → batch kế tiếp khi đủ dependency/tài nguyên. Không chờ owner duyệt từng batch. Module phức tạp/rủi ro cao dùng reviewer độc lập nếu có, gộp phạm vi để tiết kiệm; nếu không có ghi self-review.
- Chỉ đánh dấu TECHNICALLY_ACCEPTED khi đủ chức năng/critical flows/permissions/migration an toàn/UI states/theme/responsive/no regressions và evidence, không còn lỗi nghiêm trọng. Thiết bị thật, Google OAuth thật hoặc external integration chưa kiểm được ghi riêng PENDING_EXTERNAL_VERIFICATION; không chặn batch độc lập. Product Owner acceptance và production approval là hai gate riêng, không được suy từ technical acceptance.

- Targeted tests trong batch; regression tại tích hợp. Xem `docs/TEST_PLAN.md`, `docs/ACCEPTANCE_CRITERIA.md` và scripts trong package.json. Lệnh nền: `npm test`, `npm run test:frontend -- --maxWorkers=1`, `npm run build`; browser qua Playwright.
- MySQL integration chỉ schema test đã xác minh, xem guard/fixture cleanup trước chạy. Không production accounts/load tests. Fixture/mock evidence khác Google E2E; báo cáo cũ khác fresh tests.
- UI mới: navigation đúng role, responsive, Light/Dark, loading/empty/error, validation, privacy và actual screenshots. 429 không logout, không retry storm; lazy routes, bounded workers/inputs/cache.
- Sau mỗi batch cập nhật duy nhất `docs/IMPLEMENTATION_STATUS.md` và `docs/HANDOFF.md`: file/module, migration, test mới, blocker, next step và cách mở localhost. Trạng thái NOT_STARTED/IN_PROGRESS/IMPLEMENTED/TESTED/TECHNICALLY_ACCEPTED/PENDING_EXTERNAL_VERIFICATION/BLOCKED/DEFERRED theo Definition of Done. Chỉ sửa Codex.md khi có kiến thức/kiến trúc ổn định mới.
