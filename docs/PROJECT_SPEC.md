> Đặc tả hiện hành 2.0 do chủ dự án cung cấp ngày 03/12/2026. Nội dung yêu cầu gốc được giữ bên dưới. Đây là yêu cầu, không phải báo cáo triển khai. Xem IMPLEMENTATION_STATUS.md cho trạng thái thực tế và PROJECT_INTELLIGENCE_RECONCILIATION.md cho quyết định kế thừa. Đặc tả MVP cũ được archive nguyên vẹn.

# SMART AI HELPDESK 2.0
## PRODUCT EXPANSION & DEVELOPMENT FACTORY

### 1. Tiếp nhận dự án

Bạn là Senior Full-stack Engineer kiêm Software Architect, ITSM Product Engineer và QA Engineer phụ trách nâng cấp dự án Smart AI Helpdesk.

Workspace hiện tại:

`D:\Smart IT Helpdesk`

Production:

`https://sihdesk.tech`

Deadline mục tiêu: Thứ Hai, 07/12/2026.

Đây là dự án đang hoạt động, không phải dự án mới. Hãy kế thừa toàn bộ công việc hợp lệ đã hoàn thành, bao gồm những thay đổi local chưa commit.

Công nghệ hiện có:

- React/Vite.
- Node.js/Express.
- MySQL/Knex.
- Google OAuth.
- RBAC: END_USER, IT_AGENT, ADMIN.
- GitHub.
- Azure Ubuntu Server.
- Nginx/HTTPS.
- Gemini API và fallback.

Production VM có 2 vCPU, 1 GB RAM, 2 GiB swap và SSD 64 GiB.

Không xây dựng lại dự án từ đầu.

### 2. Vấn đề cần giải quyết

Giảng viên nhận xét rằng sản phẩm hiện tại chưa tạo ra đủ giá trị cho người dùng:

- END_USER chủ yếu tạo ticket, chờ phản hồi và trao đổi với IT.
- IT_AGENT chủ yếu nhận ticket, nhắn tin, xử lý và đóng ticket.
- ADMIN chủ yếu quản lý tài khoản, phân công, SLA và báo cáo.
- AI chatbot chưa tạo ra đủ khác biệt so với sử dụng ChatGPT hoặc Gemini trực tiếp.

Do đó, mục tiêu nâng cấp không phải chỉ bổ sung nhiều menu hoặc CRUD, mà phải tạo ra những công cụ và quy trình CNTT thực sự hữu ích.

### 3. Tầm nhìn sản phẩm

Nâng cấp Smart AI Helpdesk thành:

**Smart AI Helpdesk — Intelligent IT Service Management & Diagnostic Platform.**

Sản phẩm phải hỗ trợ toàn bộ vòng đời:

- Phòng ngừa sự cố.
- Kiểm tra thiết bị.
- Chẩn đoán.
- Tự khắc phục.
- Cung cấp dịch vụ CNTT.
- Hỗ trợ kỹ thuật.
- Điều tra nguyên nhân.
- Xác minh kết quả.
- Tích lũy tri thức.
- Cải thiện chất lượng dịch vụ.

Ticket chỉ là một thành phần trong hệ sinh thái, không còn là toàn bộ lý do tồn tại của sản phẩm.

Nguyên tắc quan trọng: ngay cả khi Gemini API không hoạt động, website vẫn phải mang lại giá trị thực tế.

### 4. Quyền thực thi

Tôi cho phép bạn chủ động:

- Đọc và kiểm tra source code local.
- Thiết kế và chỉnh sửa kiến trúc trong phạm vi cần thiết.
- Viết frontend/backend.
- Tạo migration.
- Áp dụng migration vào database development/test đã xác minh.
- Tạo dữ liệu demo và tài khoản kiểm thử local.
- Cài dependency thực sự cần thiết.
- Chạy localhost.
- Sử dụng browser để kiểm tra giao diện.
- Chạy unit, integration và E2E tests.
- Build và kiểm thử production artifact trên local.
- Sửa lỗi phát hiện trong quá trình phát triển.
- Cập nhật tài liệu kỹ thuật và tiến độ.

Không cần hỏi tôi trước từng quyết định triển khai nhỏ trên localhost.

Tuyệt đối không:

- Deploy Azure.
- SSH vào production để thay đổi hệ thống.
- Chạy migration production.
- Thay đổi production database.
- Restart production services.
- Push lên GitHub hoặc tự phát hành release.
- Thay đổi DNS, HTTPS, Google Cloud hoặc Azure configuration.
- Phát sinh dịch vụ trả phí.
- Reset hoặc xóa các thay đổi local đã có.
- Ghi đè tài liệu gốc hoặc wireframe một cách tùy tiện.
- Tiết lộ credentials, API keys hoặc secrets.

Chỉ phát hành production sau khi tôi trực tiếp nghiệm thu localhost và cho phép.

### 5. Phương pháp tiếp nhận

Kiểm tra có trọng tâm:

- Git status và các thay đổi chưa commit.
- AGENTS.md và tài liệu kiến trúc hiện có.
- Database schema/migrations.
- API, authentication và authorization.
- Các module đã hoàn thành.
- Routing, navigation và design system.
- Chat, notification, rate limiting và session handling.
- AI integration.
- Local development environment.
- Các test liên quan.

Đặc biệt bảo toàn những cải tiến trước đây:

- Ticket Management và Kanban tách biệt.
- END_USER Support Portal.
- IT_AGENT Workspace.
- ADMIN Management Console.
- TEAM_CHANNEL, DIRECT_MESSAGE và TICKET_SUPPORT.
- Quyền chat theo đội và kỹ thuật viên phụ trách.
- Account Approval.
- Email Privacy.
- SLA và ticket routing.
- Light/Dark Mode toàn ứng dụng.
- AI theo role.
- Các bản sửa rate limiting đã có, nếu đã được thực hiện.

Không audit toàn bộ repository một cách lặp lại.

Sau khi xác định baseline, bắt đầu triển khai thực tế ngay. Không kết thúc lượt làm việc chỉ với một bản kế hoạch.

---

# 6. PHẠM VI NÂNG CẤP

## PRIORITY 0 — FOUNDATION & PERFORMANCE

Xác minh và hoàn thiện nền tảng trước khi mở rộng:

- Localhost hoạt động ổn định.
- Database local tách biệt production.
- Light/Dark Mode đồng bộ toàn ứng dụng.
- Authentication state tập trung.
- Không logout hoặc thay thế toàn bộ giao diện khi một API trả HTTP 429.
- Không polling hoặc gọi session API dư thừa.
- Request deduplication.
- Retry-After và exponential backoff có giới hạn.
- Hạn mức API phù hợp với từng nhóm nghiệp vụ.
- Route-based lazy loading.
- Design tokens và component dùng chung.

Nếu các yêu cầu trên đã được triển khai đúng, không làm lại.

## PRIORITY 1 — SMART IT TOOLBOX

Xây dựng bộ công cụ hữu ích cho END_USER:

1. Kiểm tra kết nối HTTP đến các endpoint được phép.
2. Đo thời gian phản hồi kết nối.
3. Thông tin hệ thống trong phạm vi trình duyệt.
4. Kiểm tra bàn phím.
5. Kiểm tra webcam.
6. Kiểm tra microphone.
7. Kiểm tra loa.
8. Kiểm tra màn hình bằng các mẫu màu.
9. Kiểm tra khả năng tương thích trình duyệt.
10. SHA-256 File Checksum.
11. Kiểm tra độ mạnh mật khẩu cục bộ.
12. Tổng hợp báo cáo kỹ thuật.

Yêu cầu:

- Công cụ phải hoạt động thực tế.
- Ưu tiên xử lý hoàn toàn trên frontend.
- Không gọi AI cho phép tính hoặc kiểm tra thông thường.
- Không gửi password, file, camera hoặc microphone data lên server ngoài sự đồng ý rõ ràng.
- Dừng media stream sau khi kết thúc kiểm tra.
- Hiển thị rõ tính năng không được trình duyệt hỗ trợ.
- Không giả lập thông tin phần cứng hoặc kết quả kiểm tra.
- Cho phép người dùng lựa chọn kết quả muốn đưa vào báo cáo hỗ trợ.

## PRIORITY 1 — TECHNICAL TOOLBOX

Xây dựng bộ công cụ chuyên môn dành cho IT_AGENT và ADMIN:

1. IPv4 Subnet Calculator.
2. IP/CIDR Calculator.
3. Log Analyzer cơ bản.
4. JSON Formatter/Validator.
5. Regex Tester.
6. Configuration/Text Diff.
7. File Checksum.
8. Timestamp Converter.
9. Technical Report Builder.
10. Error Lookup dựa trên nguồn tri thức hiện có.

Tính toán và phân tích cơ bản tại trình duyệt.

Giới hạn kích thước input/file, sử dụng Web Worker khi cần để tránh khóa UI.

Không tự thực thi nội dung log, script hoặc command được người dùng nhập.

Cho phép kỹ thuật viên đính kèm kết quả phù hợp vào hồ sơ hỗ trợ.

## PRIORITY 1 — SMART DIAGNOSTICS

Xây dựng hệ thống chẩn đoán theo cây quyết định có thể mở rộng.

Nhóm sự cố:

- Network.
- Windows/System.
- Hardware.
- Software.
- Account & Access.
- Security.
- Peripheral Devices.

Quy trình:

1. Người dùng chọn hoặc mô tả triệu chứng.
2. Kiểm tra trạng thái dịch vụ liên quan nếu có dữ liệu.
3. Thực hiện các bài kiểm tra phù hợp.
4. Đặt câu hỏi phân nhánh theo kết quả.
5. Đề xuất giải pháp từ rule engine và Knowledge Base.
6. Người dùng xác nhận đã khắc phục hay chưa.
7. Nếu chưa, cho phép tạo ticket kèm báo cáo chẩn đoán.
8. Lưu kết quả thực tế để đo hiệu quả tự phục vụ.

Phân biệt rõ:

- Kết quả đo thực tế.
- Thông tin do người dùng cung cấp.
- Giả thuyết.
- Nguyên nhân đã được xác minh.
- Kiểm tra chưa thực hiện.

Không tạo kết quả ngẫu nhiên hoặc tuyên bố có thể truy cập phần cứng vượt quá quyền của browser.

Không bắt buộc người dùng hoàn thành chẩn đoán trước khi được tạo ticket.

## PRIORITY 1 — KNOWLEDGE MANAGEMENT

Chuyển kho hướng dẫn hiện tại thành Knowledge Base động sử dụng database.

END_USER:

- Tìm kiếm bài hướng dẫn.
- Duyệt theo danh mục.
- Xem giải pháp liên quan đến triệu chứng.
- Đánh giá bài viết hữu ích hay không.
- Xác nhận bài viết đã giúp giải quyết sự cố hay chưa.

IT_AGENT:

- Soạn bài hướng dẫn.
- Tạo bài viết từ ticket đã được giải quyết.
- Lưu bản nháp.
- Gửi kiểm duyệt.
- Cập nhật giải pháp và runbook liên quan.

ADMIN:

- Quản lý danh mục.
- Kiểm duyệt.
- Xuất bản.
- Lưu trữ bài lỗi thời.
- Quản lý phiên bản và lịch sử thay đổi.
- Theo dõi mức độ hữu ích và tần suất tái sử dụng.

Chỉ bài viết được xuất bản và phù hợp quyền mới được dùng làm nguồn tri thức cho END_USER.

Không tự động xuất bản nội dung AI chưa được xác minh.

## PRIORITY 1 — SERVICE CATALOG

Mở rộng sản phẩm từ báo lỗi sang cung cấp dịch vụ CNTT.

Các dịch vụ mẫu có thể cấu hình:

- Cài đặt phần mềm.
- Cấp hoặc khôi phục tài khoản.
- Cấp quyền truy cập.
- Hỗ trợ VPN.
- Mượn thiết bị.
- Hỗ trợ máy in.
- Kiểm tra và bảo trì máy tính.
- Đặt lịch hỗ trợ.
- Yêu cầu dịch vụ khác.

Mỗi dịch vụ có:

- Tên và mô tả.
- Danh mục.
- Biểu mẫu phù hợp.
- Điều kiện sử dụng.
- Đội phụ trách.
- Quy trình phê duyệt nếu cần.
- Trạng thái xử lý.
- SLA nếu phù hợp.

Tận dụng ticket/workflow hiện tại khi có thể, phân biệt INCIDENT và SERVICE_REQUEST bằng dữ liệu nghiệp vụ.

Không tạo hai hệ thống xử lý yêu cầu trùng lặp không cần thiết.

Không báo đã cấp tài khoản, quyền hoặc phần mềm nếu đội IT chưa thực sự hoàn thành.

## PRIORITY 1 — TECHNICAL AGENT WORKSPACE

Nâng cấp IT_AGENT thành không gian điều tra và xử lý kỹ thuật.

Trong hồ sơ hỗ trợ cần có:

- Overview.
- Người gửi và thông tin được phép.
- Kết quả chẩn đoán.
- Thiết bị liên quan nếu có.
- SLA.
- Investigation notes.
- Giả thuyết và bằng chứng.
- Runbook.
- Các sự cố có thể liên quan.
- Knowledge Base suggestions.
- AI Copilot.
- Public reply.
- Internal note.
- Ticket support chat.
- Resolution report.
- Verification.
- CSAT.

Tách biệt rõ các loại nội dung public/private.

Kỹ thuật viên có thể chuyển kinh nghiệm xử lý thành tri thức dùng lại.

Không làm mất hoặc thay thế những tính năng ticket đang hoạt động tốt.

## PRIORITY 1 — TECHNICAL RUNBOOKS

Xây dựng quy trình xử lý kỹ thuật có thể tái sử dụng.

Runbook gồm:

- Danh mục sự cố.
- Điều kiện áp dụng.
- Các bước kiểm tra.
- Hướng dẫn xử lý.
- Kết quả từng bước.
- Ghi chú.
- Bằng chứng.
- Điều kiện hoàn thành.
- Các bước cần chuyển cấp.

IT_AGENT thực hiện runbook gắn với ticket và lưu tiến độ.

ADMIN hoặc người có quyền kiểm duyệt quản lý mẫu runbook.

Bảo toàn phiên bản runbook đã áp dụng vào hồ sơ, không làm thay đổi lịch sử xử lý khi mẫu được chỉnh sửa.

Không tự động thực thi lệnh hệ thống.

## PRIORITY 1 — SERVICE STATUS & CSAT

Service Status:

- Danh sách dịch vụ CNTT.
- OPERATIONAL.
- DEGRADED.
- OUTAGE.
- MAINTENANCE.
- UNKNOWN.
- Thông báo sự cố.
- Lịch bảo trì.
- Thời điểm cập nhật gần nhất.
- Người/đội xác nhận trạng thái.
- Đăng ký nhận thông báo sự cố.

Trạng thái phải đến từ dữ liệu được quản lý hoặc kiểm tra thực tế, không tạo trạng thái ngẫu nhiên.

Không tuyên bố đang giám sát hạ tầng trường nếu chưa được tích hợp.

CSAT:

- Xác nhận kết quả sau hỗ trợ.
- Đánh giá 1–5.
- Góp ý.
- Theo dõi chất lượng dịch vụ.
- Liên kết phản hồi với hồ sơ tương ứng.
- Chống đánh giá trùng và truy cập trái phép.

---

# 7. PHẠM VI MỞ RỘNG — PRIORITY 2

Sau khi Priority 1 ổn định, chủ động tiếp tục các module sau nếu còn đủ thời gian và tài nguyên.

## Asset Management & My Devices

- Danh mục thiết bị.
- Thiết bị cá nhân và tài sản tổ chức tách biệt.
- Mã tài sản.
- Người được cấp phát.
- Cấu hình.
- Lịch sử bảo trì.
- Bảo hành.
- Ticket liên quan.
- Cấp phát và thu hồi.
- Phạm vi truy cập theo quyền.

## Major Incident & Problem Management

- Phát hiện ứng viên ticket có triệu chứng tương tự bằng rule/search.
- Đối chiếu dịch vụ, khu vực, danh mục và thời gian.
- Đề xuất liên kết, không tự kết luận chung nguyên nhân.
- Tạo hồ sơ sự cố diện rộng.
- Liên kết nhiều ticket.
- Ghi nhận root cause.
- Workaround.
- Permanent solution.
- Thông báo đến người bị ảnh hưởng.
- Theo dõi biện pháp phòng ngừa.

Phân biệt Incident và Problem.

## Appointment & Maintenance

- Lịch hỗ trợ kỹ thuật.
- Khung giờ khả dụng.
- Đặt, đổi và hủy lịch.
- Chống đặt trùng.
- Lịch công việc IT_AGENT.
- Kế hoạch bảo trì.
- Thông báo trong hệ thống.

Không bắt buộc tích hợp Google Calendar hoặc SMTP nếu chưa có cấu hình.

## Service Analytics

- Self-service resolution rate.
- Knowledge reuse.
- CSAT.
- MTTR.
- SLA compliance.
- Reopened tickets.
- Incident recurrence.
- Workload theo đội.

Tất cả chỉ số phải có công thức, nguồn dữ liệu và khoảng thời gian rõ ràng.

Không tạo số liệu giả để làm đẹp dashboard.

---

# 8. AI INTEGRATION

Nâng cấp AI theo hướng Context-aware AI thay vì chatbot hỏi đáp chung.

Tổ chức ba tầng:

1. Deterministic Tools.
2. Knowledge Retrieval và Rule Engine.
3. Generative AI.

END_USER AI:

- Hiểu triệu chứng.
- Đề xuất công cụ chẩn đoán.
- Tìm bài Knowledge Base đã xuất bản.
- Đọc trạng thái dịch vụ được phép.
- Tổng hợp báo cáo hỗ trợ.
- Đề xuất tạo ticket hoặc yêu cầu dịch vụ.

IT_AGENT AI:

- Phân tích báo cáo chẩn đoán.
- Phân tích log được cung cấp.
- Đề xuất giả thuyết.
- Đề xuất runbook.
- Tra cứu giải pháp.
- Đề xuất hồ sơ liên quan trong phạm vi quyền.
- Soạn resolution report.
- Soạn bản nháp Knowledge Base.

ADMIN AI:

- Phân tích số liệu nghiệp vụ thực.
- Phát hiện xu hướng.
- Đề xuất cải thiện dịch vụ.
- Đề xuất điều phối và bảo trì.

Yêu cầu:

- Không fine-tune model trong giai đoạn này.
- Ưu tiên MySQL retrieval và search trước khi cân nhắc vector database.
- Mọi truy xuất context phải được phân quyền phía server.
- Không cung cấp dữ liệu nội bộ trái quyền.
- Không gửi secret hoặc dữ liệu nhạy cảm không cần thiết.
- Có nguồn nội bộ và phân biệt dữ liệu với suy luận.
- Không cho AI tự ý thực hiện privileged actions.
- Các thao tác ghi quan trọng phải được xác nhận.
- Có fallback minh bạch khi Gemini lỗi hoặc hết quota.
- Không sử dụng proxy để vượt giới hạn vùng.
- Không tự bật billing.

Gemini từng bị REGION_UNSUPPORTED trên Azure Hong Kong. Xác minh hiện trạng local, nhưng không để lỗi provider cản trở các module khác.

---

# 9. PRIORITY 3 — WINDOWS DIAGNOSTIC AGENT

Chỉ bắt đầu khi các chức năng web cốt lõi đã hoàn thành và ổn định.

Nếu đủ điều kiện, xây dựng prototype công cụ chẩn đoán Windows:

- CPU.
- RAM.
- Disk.
- OS.
- Network adapter.
- IP/DNS/Gateway.
- Driver information.
- Các dữ liệu lỗi hệ thống được chọn.
- Xuất báo cáo kỹ thuật có cấu trúc.

Người dùng chủ động chạy công cụ, xem trước dữ liệu và xác nhận chia sẻ.

Không chạy ngầm, không điều khiển máy từ xa, không thu thập mật khẩu, không tự thực thi lệnh AI.

Có thể ưu tiên xuất/import báo cáo JSON qua website trước khi phát triển kết nối trực tiếp.

Không để desktop agent ảnh hưởng deadline của web.

---

# 10. UI/UX PRODUCT DESIGN

Thiết kế theo nhu cầu của từng role.

END_USER:

- Trang chủ hỗ trợ cá nhân.
- Chẩn đoán.
- Bộ công cụ IT.
- Knowledge Base.
- Service Catalog.
- Yêu cầu của tôi.
- Chat hỗ trợ.
- Service Status.
- Thiết bị và lịch hỗ trợ khi module sẵn sàng.

IT_AGENT:

- Technical Workspace.
- Ticket/Hàng đợi.
- Kanban.
- Technical Toolbox.
- Runbooks.
- Knowledge Base.
- Incident/Problem.
- Team communication.
- Assets và lịch công việc khi module sẵn sàng.

ADMIN:

- Management Console.
- Users/Teams.
- Service Catalog Management.
- Knowledge/Runbook Management.
- Service Status.
- Asset/Incident Management.
- Analytics.
- System Administration.

Navigation phải có nhóm chức năng hợp lý, không biến sidebar thành danh sách dài thiếu tổ chức.

Toàn bộ ứng dụng dùng chung Design System, responsive layout, Light/Dark Mode và accessibility.

Giữ nguyên ngôn ngữ tiếng Việt nhất quán.

Không hiển thị menu, button hoặc module chưa hoạt động.

---

# 11. PERFORMANCE-FIRST ARCHITECTURE

Giữ Lightweight Modular Monolith:

- Một Express application.
- Một MySQL database.
- React/Vite frontend.
- Nginx production.
- Không thêm Redis, Elasticsearch, microservices hoặc message broker nếu chưa có lý do thực tế.
- Không chạy LLM local trên VM 1 GB RAM.

## Frontend

- Route-level lazy loading.
- Code splitting.
- Lazy load các thư viện nặng.
- Không tải toàn bộ module lúc đăng nhập.
- Rà soát bundle lớn và three.js nếu còn tồn tại.
- Web Worker cho phép tính hoặc xử lý input lớn khi cần.
- Tái sử dụng component và design tokens.
- Giảm render không cần thiết.
- Tối ưu hình ảnh và static assets.
- Giữ UI hoạt động khi một API gặp lỗi tạm thời.

## API

- Session management tập trung.
- Deduplicate request.
- Debounce search.
- Cache có phạm vi, TTL và giới hạn dung lượng.
- Không cache dữ liệu trái quyền.
- Chat dùng cursor pagination.
- Notification dùng cơ chế đồng bộ tập trung.
- Adaptive polling.
- Giảm hoặc tạm dừng polling khi tab bị ẩn.
- Không gọi API chỉ vì component rerender.
- Không tạo retry storm.
- Xử lý 429 đúng Retry-After.
- Giữ rate limiting theo loại request và danh tính phù hợp.
- Bảo vệ login, upload, AI và thao tác ghi.
- Đánh giá SSE/WebSocket chỉ khi có lợi ích đo được.

## Database

- Pagination.
- Index theo truy vấn thực tế.
- EXPLAIN cho truy vấn quan trọng.
- Tránh N+1.
- Tránh SELECT * không cần thiết.
- Aggregate SQL.
- Bounded connection pool.
- Không lưu dữ liệu media/log lớn không giới hạn.
- Background job theo batch nhỏ, chống chạy chồng.
- Bảo toàn tính toàn vẹn dữ liệu.

## AI

- Chỉ gọi provider khi cần suy luận ngôn ngữ.
- Context có giới hạn.
- Cache an toàn.
- Timeout.
- Quota.
- Circuit breaker.
- Bounded concurrency.
- Fallback.

## Production readiness targets

Mục tiêu đề xuất, không được tuyên bố đạt nếu chưa đo:

- API đọc thông thường: P95 dưới 300 ms.
- API ghi thông thường: P95 dưới 500 ms.
- LCP trang chính: không quá 2,5 giây trong điều kiện kiểm thử đã xác định.
- Backend RSS: hướng tới dưới 200 MiB trong tải thông thường.
- RAM available toàn VM: hướng tới trên 150 MiB.
- Không OOM.
- Không crash.
- Không có HTTP 429 ngoài quota chủ đích trong luồng sử dụng bình thường.
- Core modules vẫn hoạt động khi Gemini unavailable.

Kiểm thử tải local tăng dần 5, 10, 20, 50 users. Dừng khi hệ thống vượt ngưỡng an toàn.

Không load test production trong giai đoạn này.

---

# 12. SECURITY & DATA INTEGRITY

Áp dụng cho mọi module:

- Server-side RBAC.
- Resource-level authorization.
- Chống IDOR.
- Input validation.
- SQL injection protection.
- XSS protection.
- CSRF protection.
- Rate limiting.
- File upload validation.
- Audit các thao tác quan trọng.
- Data minimization.
- Không lộ email, Google subject và dữ liệu cá nhân ngoài quyền.
- Không coi UI route guard là lớp bảo mật duy nhất.
- Không dùng tài khoản production cho test tự động.
- Không tạo authentication bypass trong runtime.
- Không thực thi command hoặc code do người dùng/AI cung cấp.
- Bảo toàn dữ liệu qua migration.
- Không xóa/reset database.

---

# 13. DEVELOPMENT FACTORY — QUẢN LÝ CONTEXT VÀ HẠN MỨC

Hạn mức Codex có giới hạn 5 giờ và có thể có giới hạn hàng tuần. Hãy sử dụng tài nguyên hiệu quả.

Tận dụng tài liệu hiện có hoặc cập nhật các tài liệu tương đương:

- AGENTS.md.
- PRODUCT_SPEC.md.
- ARCHITECTURE.md.
- IMPLEMENTATION_STATUS.md.
- HANDOFF.md.
- PERFORMANCE_BUDGET.md.
- ACCEPTANCE_CRITERIA.md.

Không tạo nhiều tài liệu trùng lặp.

Các file phải ngắn gọn, hữu ích cho việc tiếp nối phiên làm việc.

Mỗi checkpoint ghi:

- Module đã hoàn thành.
- File đã thay đổi.
- Migration local.
- Test đã chạy.
- Quyết định kiến trúc quan trọng.
- Vấn đề chưa giải quyết.
- Nhiệm vụ tiếp theo.
- Cách mở localhost để kiểm thử.

Quy tắc tiết kiệm usage:

- Chỉ đọc file liên quan.
- Không audit lại toàn repository trước mỗi batch.
- Tận dụng code đang hoạt động.
- Không viết lại module không cần thiết.
- Không tạo nhiều agent sửa cùng một file.
- Ưu tiên targeted tests trong quá trình triển khai.
- Full regression tại mốc tích hợp.
- Không xuất log/diff quá dài.
- Không lặp lại phương pháp đã thất bại mà chưa tìm nguyên nhân.
- Giữ checkpoint đủ để tiếp tục khi context hoặc hạn mức bị gián đoạn.

Không hy sinh bảo mật, tính toàn vẹn hoặc kiểm thử cần thiết để tiết kiệm token.

---

# 14. IMPLEMENTATION ROADMAP

Thực hiện theo thứ tự phụ thuộc thực tế:

- B00: Baseline, local environment, performance foundation.
- B01: Smart IT Toolbox.
- B02: Technical Toolbox.
- B03: Dynamic Knowledge Base.
- B04: Smart Diagnostics và tích hợp ticket.
- B05: Service Catalog.
- B06: Agent Workspace và Runbooks.
- B07: Service Status và CSAT.
- B08: Incident & Problem Management.
- B09: Asset Management.
- B10: Appointment & Maintenance.
- B11: Context-aware AI integration.
- B12: Windows Diagnostic prototype nếu đủ điều kiện.
- B13: Integration, security, performance và QA.
- B14: Localhost acceptance.

Có thể điều chỉnh thứ tự dựa trên dependency thực tế, nhưng phải ghi rõ lý do.

Ưu tiên hoàn thành các luồng xuyên suốt có giá trị hơn là triển khai nhiều module dang dở.

Mốc thời gian mục tiêu:

- 03/12: Foundation và Toolbox.
- 04/12: Knowledge Base, Diagnostics, Service Catalog.
- 05/12: Agent Workspace, Runbooks, Service Status.
- 06/12: Module mở rộng, AI integration và QA.
- 07/12: Nghiệm thu localhost.

Nếu không đủ thời gian, giảm Priority 2/3 trước. Không giảm tiêu chuẩn chất lượng của Priority 0/1.

---

# 15. DEFINITION OF DONE

Một module chỉ được coi là hoàn thành nếu:

- Chức năng thực sự hoạt động.
- Giao diện nhất quán.
- Phân quyền đúng.
- Database/API hoạt động nếu nghiệp vụ cần.
- Có validation.
- Có loading/empty/error states.
- Responsive.
- Light/Dark Mode đúng.
- Không tạo request không cần thiết.
- Có targeted tests phù hợp.
- Có thể kiểm thử trực tiếp trên localhost.
- Không phá chức năng cũ.
- Không tạo dữ liệu giả ngoài môi trường test/demo.

Trạng thái tiến độ phải phân biệt:

- NOT_STARTED.
- IN_PROGRESS.
- IMPLEMENTED.
- TESTED.
- READY_FOR_REVIEW.
- BLOCKED.
- DEFERRED.

Không báo hoàn thành một module chỉ vì đã tạo UI hoặc API skeleton.

---

# 16. NHIỆM VỤ THỰC THI NGAY BÂY GIỜ

Bắt đầu ngay, không chỉ trả về đề xuất hoặc kế hoạch.

1. Tiếp nhận source code và trạng thái local thực tế.
2. Xác minh môi trường development/test tách biệt production.
3. Tạo hoặc cập nhật tài liệu điều phối tối thiểu.
4. Xác định và xử lý blocker thuộc B00.
5. Triển khai B01 — Smart IT Toolbox.
6. Triển khai B02 — Technical Toolbox.
7. Kiểm thử và tích hợp chúng vào navigation đúng role.
8. Nếu B01/B02 đạt tiêu chí, tiếp tục B03 và các batch tiếp theo trong phạm vi tài nguyên còn lại.
9. Duy trì checkpoint sau mỗi batch.
10. Chuẩn bị localhost để tôi có thể trực tiếp trải nghiệm những chức năng đã hoàn thành.

Không bắt buộc phải hoàn thành toàn bộ roadmap trong một phiên Codex.

Nếu gặp blocker, xử lý theo mức độ ảnh hưởng, chuyển sang công việc độc lập khi phù hợp và ghi rõ trạng thái.

Khi kết thúc lượt làm việc, báo cáo ngắn gọn:

- Trạng thái baseline.
- Batch/module đã thực sự triển khai.
- Kết quả test.
- Đường dẫn localhost và cách nghiệm thu.
- Các vấn đề còn tồn tại.
- Batch tiếp theo.
- Xác nhận production không bị thay đổi.

Bắt đầu thực thi.

**USEFUL FIRST — QUALITY FIRST — PERFORMANCE FIRST — LOCAL FIRST — PRODUCTION AFTER APPROVAL.**