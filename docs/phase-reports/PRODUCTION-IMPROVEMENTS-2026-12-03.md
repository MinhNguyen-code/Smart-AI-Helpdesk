# Smart AI Helpdesk — nghiệm thu bản cải tiến 03/12/2026

Thời gian báo cáo: 03/12/2026, Asia/Bangkok. Workspace: `D:\Smart IT Helpdesk`.

**Đã backup, chạy migration 012–014 và kích hoạt production sau xác nhận rõ của chủ dự án.** Website đang chạy release `f8074266128f-improvements-20261202T203311Z`. Chưa commit/push GitHub.

## Cập nhật phân tuyến — sau phản hồi ngày 03/12/2026

Đã sửa cấu hình vận hành khiến trang báo phân tuyến chưa kích hoạt. Backup mới `/var/backups/sihdesk/20261203T005235Z` được kiểm tra SHA-256, gzip, tar trước thay đổi. Chỉ đổi `TICKET_ROUTING_ENABLED` sang true, giữ nguyên các biến môi trường khác, restart dịch vụ và xác minh READY. Không thêm migration hoặc thay code release.

Theo lựa chọn của chủ dự án “Chia đội chuyên môn, tôi sẽ chỉ định”, đã lưu cấu hình version 2 với bốn đội và ánh xạ danh mục thực: NETWORK (IT Mạng), APPLICATION_LMS (Ứng dụng/LMS), HARDWARE_ONSITE (Phần cứng/Tại chỗ), ACCOUNT_ACCESS (Tài khoản/Quyền truy cập). Đã reload trình duyệt và đọc lại cấu hình từ production; `auto_assign=true`, giới hạn 10 ticket mở/người. **Chưa gán thành viên vào đội: chủ dự án chọn tự chỉ định. Vì vậy chưa tuyên bố tự giao người phụ trách đã nghiệm thu trên production.** Bản nháp đội chung trước đó đã bỏ, không được lưu.

Kỹ thuật viên hiện được UI liệt kê gồm Nguyễn Đình Thạnh, Ngọc Minh Nguyễn và Trần Thế Vinh; không tự thêm họ vào mọi đội hoặc thay đổi role. Khi chủ dự án chọn thành viên, bật “Đang nhận việc” và lưu, ticket mới có tuyến rõ sẽ chọn người đủ điều kiện, ít ticket mở nhất, rồi lâu chưa nhận việc nhất. Nhóm chưa có người/không ai nhận việc/đủ tải vào TEAM_QUEUE; tín hiệu thiếu hoặc xung đột vào REVIEW_REQUIRED. Không tự phân lại ticket cũ hoặc thay người phụ trách hiện tại. Việc lưu đội/danh mục là cấu hình sử dụng thật theo yêu cầu, không seed demo.

Kiểm tra đúng phạm vi: routing policy 5/5 PASS; giao diện routing 9/9 PASS; HTTPS readiness READY sau thay đổi. Không tạo ticket thử trên production. Bằng chứng local ignored: `routing-enable-production.log`, `routing-policy-verification.log`, `routing-ui-verification.log`. Quyền truy cập kênh/ticket vẫn theo membership thực; phần chỉ định thành viên và nghiệm thu ticket thật sau đó còn chờ chủ dự án.

## Cập nhật production — 07:46 ngày 03/12/2026 (UTC+7)

- Backup đã xác minh trước khi đổi phiên bản; bản cuối sau đóng băng chat cũ: `/var/backups/sihdesk/20261203T004212Z`. Database/config/uploads được lưu riêng với mode 600; SHA-256, gzip và tar kiểm tra PASS. Không in nội dung backup/credentials.
- Ba migration 012, 013, 014 đã hoàn tất: tổng 14 migration. Runtime dùng account riêng; migration dùng account DDL giới hạn đã có. Không reset hoặc seed.
- Cả 10 tin legacy tồn tại ngay trước chuyển phiên bản được giữ nguyên: 2 tin nhập vào DM staff có phạm vi rõ; 8 tin trong legacy review, không phát lại vào feed chung. Các số liệu 2 tin trong phần audit cũ dưới đây là snapshot trước khi chủ dự án tiếp tục sử dụng website; kết quả sau migration là 10/2/8.
- Tài khoản trước/sau deployment giữ nguyên **2 ADMIN + 1 IT_AGENT + 5 END_USER**, không thay role. Đây là trạng thái mới do đã có thao tác vận hành sau snapshot 2 ADMIN + 6 END_USER trước đó. Ticket vẫn 0 tại lúc chuyển release; không tạo ticket demo trên production.
- Backend/frontend current đều trỏ release mới. Nginx/MySQL/sihdesk active, NRestarts=0; readiness READY. MySQL 3306 và Express 5000 vẫn chỉ nghe 127.0.0.1. Không thay firewall, VM, region, DNS hoặc tạo dịch vụ trả phí.
- Smoke HTTPS/assets/private-path denial/CSRF/cookie/OAuth redirect PASS. Phiên ADMIN Google đang có vẫn sử dụng được sau restart; giao diện Ticket và Kanban khác nhau, Users che email, chat mới không có email đầy đủ hiển thị. Đã hỏi một câu Wi-Fi tổng quát trên trợ lý production: có hướng dẫn từ KB và báo rõ Gemini chưa khả dụng. Không gửi nội dung ticket thật hoặc tin nhắn thử vào production.
- Frontend công khai được tải độc lập từ laptop và đối chiếu đúng SHA-256 index build production: `39adc5dc3432ce6ecdffdf04e65346a1ea87eed8b79b5e8a3f2bdc0b0d343135`; readiness bên ngoài cũng READY lúc 07:45:59.
- Sau vài phút: sihdesk MemoryCurrent 58.617.856 byte (khoảng 55,9 MiB); máy available khoảng 500 MiB, swap dùng 389 MiB. Chưa đo tải đồng thời; không suy ra SLA hoặc hiệu năng dài hạn từ snapshot này.
- SSH timeout do IP kết nối hiện tại không còn khớp IP SSH được phép. Đã dùng Run Command có sẵn qua phiên Azure Portal được xác thực để chạy đúng lệnh triển khai được chủ dự án duyệt; không mở rộng cổng/quyền hoặc cài dịch vụ mới. Cần cập nhật allowlist riêng nếu muốn tiếp tục SSH từ IP mới; chưa thay vì không cần cho lần triển khai này.
- Tại snapshot ngay sau deploy, cờ routing còn false; đã bật và lưu bốn đội sau phản hồi như mục cập nhật phân tuyến ở trên. Không tự bật workflow năm trạng thái hoặc tạo đội mẫu. Bộ kiểm thử riêng trước deploy đã nghiệm thu năm trạng thái; production giữ cấu hình workflow hiện có.

Bằng chứng mới trong thư mục ignored `work/production-improvements/`: `deployment-approved-production.log`, `post-deployment-production.log`, `public-verification-deployed.json`, `production-ticket-management.jpg`. Chưa kiểm tra lại vòng đăng nhập Google mới hoặc E2E thật cả ba role; việc dùng được session ADMIN không được coi là nghiệm thu đầy đủ ba role. Chưa diễn tập rollback/restore production. Các phần dưới lưu cả kết quả thiết kế/kiểm thử và snapshot trước kích hoạt để đối chiếu.


## 1. Vấn đề và kết quả thực hiện

| Trước | Bản ứng viên |
| --- | --- |
| `/tickets` và `/kanban` trùng mục đích | Staff có bảng hồ sơ với tìm kiếm, bộ lọc, phân trang, sắp xếp, CSV; Kanban riêng cho điều phối |
| END_USER nhìn giao diện vận hành | Cổng hỗ trợ cá nhân, yêu cầu của tôi, cập nhật từ IT, hướng dẫn, trợ lý và tài khoản cá nhân |
| Chat chung và danh sách chọn người nhận | Kênh đội, DM staff, hội thoại riêng theo ticket; backend kiểm tra từng phạm vi |
| Quyền chat dễ lệch sau chuyển giao | Quyền suy ra từ thành viên đội và người phụ trách hiện tại, kiểm tra lại khi đọc/gửi |
| Người dùng Google mới bị từ chối chung chung | Yêu cầu phê duyệt riêng; chưa được duyệt không có quyền vào dữ liệu nội bộ |
| Email lộ qua tên/danh sách/API | Projection và redaction phía server; giao diện tên hiển thị, Admin xem email khi cần |
| Copilot chưa rõ phạm vi nghiệp vụ | Prompt/context theo role, giới hạn ticket, chống chỉ dẫn vượt quyền; fallback có nguồn và thông báo thật |

Không đổi stack React/Vite, Express, MySQL/Knex; không thêm Redis, broker, process chat hay dịch vụ cloud tính phí. Giữ các tài liệu gốc `Diagrams/`, `Wireframe/` ở chế độ chỉ đọc. Hai đặc tả mới của chủ dự án được dùng để điều chỉnh các màn hình có xung đột với wireframe cũ.

## 2. Giao diện theo vai trò

**END_USER:** trang chủ có số liệu yêu cầu của chính mình; yêu cầu mới; danh sách cá nhân dạng thẻ; phản hồi chính thức; chat với người phụ trách; hướng dẫn IT; trợ lý; tài khoản cá nhân. Không có Kanban, danh bạ staff, cấu hình phân tuyến hoặc KPI toàn hệ thống. Đường dẫn trực tiếp cũng bị chặn theo role, ngoài lớp kiểm tra API.

**IT_AGENT:** công việc được giao, đội hiện tại, bảng tra cứu trong phạm vi được phép, hàng chờ/Kanban, nội dung nội bộ khi có quyền xử lý, kênh đội và DM với staff. Không được đọc ticket hoặc hội thoại ngoài phạm vi chỉ bằng cách đổi ID.

**ADMIN:** quản lý tài khoản/phê duyệt, role, khóa tài khoản, đội/phân tuyến, kênh, hồ sơ và thống kê quản trị. Quyền quản trị metadata kênh không tự cấp quyền đọc mọi nội dung chat hoặc DM.

| Hành động | END_USER | IT_AGENT | ADMIN |
| --- | --- | --- | --- |
| Xem hồ sơ ticket | Chính mình | Được giao / đội / hàng chờ hợp lệ | Theo quyền quản trị ticket |
| Kanban, CSV vận hành | Không | Theo phạm vi ticket | Có |
| Public reply, ảnh | Ticket mình, khi workflow cho phép | Theo quyền xử lý | Theo chính sách ticket |
| Internal note | Không | Người có quyền nội bộ | Theo quyền nội bộ |
| TEAM_CHANNEL | Không | Thành viên đội hiện tại | Thành viên mới đọc; quản lý metadata riêng |
| DIRECT_MESSAGE | Không | Một trong hai staff của cặp | Một trong hai staff của cặp |
| TICKET_SUPPORT | Người gửi | Người phụ trách hiện tại | Chỉ khi là người gửi/phụ trách hợp lệ |
| Duyệt tài khoản / đổi role | Không | Không | Có; bảo vệ Admin cuối cùng |
| AI | Hỗ trợ IT và ticket cá nhân | Hỗ trợ xử lý trong phạm vi | Hỗ trợ quản trị với số liệu SQL thực |

Tên vai trò trong request không được dùng làm căn cứ cấp quyền. Session chỉ định danh; server lấy lại role/trạng thái tài khoản hiện tại. Chuyển người phụ trách, bỏ thành viên đội, đổi role hoặc khóa tài khoản thu hồi quyền tương ứng.

## 3. Schema và chính sách dữ liệu

```mermaid
erDiagram
    users ||--o{ account_access_requests : "approved_user/reviewer"
    support_units ||--o| conversations : TEAM_CHANNEL
    support_units ||--o{ support_unit_memberships : members
    users ||--o{ support_unit_memberships : staff
    tickets ||--o| conversations : TICKET_SUPPORT
    users ||--o{ tickets : "reporter/current assignee"
    users ||--o{ conversations : "ordered DM pair"
    conversations ||--o{ conversation_messages : messages
    users ||--o{ conversation_messages : sender
    conversations ||--o{ conversation_reads : cursors
    users ||--o{ conversation_reads : reader
    conversation_messages ||--o{ notifications : message
    chat_messages ||--o| conversation_messages : "unambiguous staff DM import"
    chat_messages ||--o| legacy_chat_review : quarantine
```

Quyền thành viên kênh đội dùng duy nhất `support_unit_memberships`; hội thoại ticket dùng reporter và assignee hiện tại trong `tickets`. Không tạo một bảng membership độc lập cạnh tranh với hai nguồn này. DM có cặp ID theo thứ tự và identity key duy nhất. Unique constraints chống mở trùng DM, kênh đội hoặc hội thoại ticket khi có request đồng thời. Tin nhắn có UUID phía client để thử gửi lại không nhân đôi.

Ba migration **đã chạy trên production sau khi chủ dự án duyệt**:

1. `20261203000012_add_account_access_requests.js`: yêu cầu phê duyệt, ràng buộc danh tính, trạng thái/version và reviewer.
2. `20261203000013_add_chat_read_positions.js`: UUID/cursor/index hỗ trợ bảo toàn chat cũ.
3. `20261203000014_add_scoped_conversations.js`: conversations/messages/reads, liên kết notification, chỉ mục, khóa ngoại và vùng chờ review lịch sử cũ.

Không xóa bảng/tin nhắn cũ, không reset, không seed demo. Migration 014 chỉ nhập DM cũ khi xác định được chính xác hai staff khác nhau; group cũ và DM có END_USER giữ nguyên và đưa vào diện review hạn chế truy cập. Kiểm tra production chỉ đọc thấy **2 tin nhắn cũ, 0 tin đủ điều kiện nhập thành staff DM**. Vì vậy dự kiến cả 2 tin sẽ được giữ nguyên và cách ly để chủ dự án review, không phát lại cho các tài khoản khác. Đây là dự kiến trước migration, chưa phải kết quả migration production.

Workflow được giữ theo cờ cấu hình hiện tại. Bản kiểm thử đã chạy cả chế độ tương thích và năm trạng thái. Khi bật năm trạng thái, PENDING_USER/RESOLVED/CLOSED hiển thị theo trạng thái thực. RESOLVED cho phép yêu cầu mở lại theo chính sách; CLOSED là kết thúc và chat chỉ đọc. Không tự bật cờ production trong giai đoạn này.

Public reply, internal note, team message và ticket support chat là bốn nội dung khác nhau. Chat không tự sao chép thành comment, không tự chuyển trạng thái hoặc ghi nhận phản hồi chính thức. Internal note và thuộc tính ghi chú riêng trong history không được trả cho END_USER.

## 4. Tài khoản, riêng tư và AI

Trạng thái tài khoản production đọc lại: **2 ADMIN + 6 END_USER**, không có IT_AGENT. Đợt bổ sung roster đã được chủ dự án cho phép trước đó giữ nguyên Admin đã có, tạo tài khoản thiếu với END_USER, không giả Google subject. Không lặp lại thao tác nâng quyền trong giai đoạn này.

Google identity mới phải có email đã xác minh; yêu cầu pending không trở thành user có quyền. Admin duyệt mặc định END_USER, reject không tự mở lại, cập nhật có version và audit. Khóa/demotion có hiệu lực với phiên đang tồn tại. Phê duyệt không cho client tự chọn người gửi hoặc quyền.

API thường không trả email/google subject; tên và nội dung nhạy cảm được che khi trả ra. CSV cùng phạm vi quyền với bảng, tối đa 5.000 hồ sơ, bỏ email và xử lý giá trị có nguy cơ được hiểu là công thức. Riêng hồ sơ cá nhân được xem email của chính mình; Admin quản lý tài khoản có quyền cần thiết, UI che mặc định và chỉ mở khi chủ động.

AI dùng prompt và context có giới hạn, **không fine-tune mô hình**. Dữ liệu ticket lấy qua kiểm tra quyền phía backend; context gửi provider là projection tường minh, không gồm danh tính, email, đường dẫn tệp hoặc secret. Admin dùng aggregate SQL thật; staff không được hỏi số liệu quản trị ngoài quyền. Có chặn yêu cầu lấy password/OTP, vượt role, prompt injection trực tiếp; đây không phải bảo đảm chống mọi prompt injection có thể tồn tại. Không có công cụ ghi database/đổi role/điều phối ticket từ AI.

Cache tách theo user/role/ticket/nội dung context, tối đa 500 mục, thời hạn 5 phút; quota 15 lượt/10 phút/user; timeout provider 8 giây; lỗi vùng có circuit break 5 phút. Kho hướng dẫn version `2026-12-03.1` cung cấp bước xử lý Wi-Fi, tài khoản, máy tính/phần mềm và hướng dẫn chuyển IT. Khi Gemini không chạy, giao diện nói rõ nguồn dự phòng.

**Kiểm tra thật từ VM:** `gemini-3.8-flash` trả HTTP 400, `REGION_UNSUPPORTED`; chưa sinh câu trả lời thành công. Không đổi model rồi báo đã sửa, không dùng proxy vượt vùng. Giữ hướng dẫn IT hiện có là phương án không thêm chi phí. Google công bố danh sách vùng và hướng sang sản phẩm cloud khác khi không thuộc vùng được hỗ trợ. [Danh sách vùng Gemini](https://aistudio.google.com/docs/available-regions).

Nếu cần Gemini thật, phải review tính khả dụng, cơ chế xác thực, dữ liệu, giá/quota của phương án chính thức trước. Luồng cloud chuẩn có yêu cầu bật billing; không được coi là miễn phí hoặc tự bật. [Hướng dẫn cloud chính thức](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start). Chuyển vùng VM hoặc thêm dịch vụ chỉ thực hiện khi chủ dự án duyệt riêng.

## 5. Kết quả kiểm thử

| Kiểm tra | Kết quả thực tế |
| --- | --- |
| Backend unit/API, Windows | **87 PASS**, 0 fail |
| Frontend, Windows | **38 PASS / 13 files**, 0 fail |
| Toàn bộ integration MySQL trên instance riêng | **37 PASS, 3 SKIP, 0 fail / 40** |
| Backend unit/API, Ubuntu 24 + Node 24.23 | **87 PASS**, 0 fail |
| Frontend trên Ubuntu, một worker | **38 PASS**, 0 fail |
| Build production Windows và Ubuntu | **PASS**; còn cảnh báo chunk lớn sẵn có |
| Audit dependencies runtime trên Ubuntu | **0 lỗ hổng** tại thời điểm kiểm tra |
| Rà secret trên 269 file source được đóng gói | **PASS**, không đưa `.env`, khóa, upload, `.git`, dữ liệu kiểm thử vào gói |
| `git diff --check` | **PASS**, còn thông báo chuẩn hóa LF/CRLF của Git |
| Cú pháp các shell deploy trên Ubuntu | **PASS** |
| Website production hiện hành | HTTPS/health/ready/assets/cookie/CSRF/protected paths/OAuth redirect **PASS** |
| Gemini generation thật từ Azure | **BLOCKED bởi vùng**, HTTP 400 |
| Kích hoạt bản mới trên production | **PASS**; full E2E thật ba role còn chưa nghiệm thu |

Instance MySQL kiểm thử là tiến trình/datadir riêng trong `work/production-improvements/`, loopback port 13307, schema `smart_it_helpdesk_new_test`. Guard kiểm tra NODE_ENV, schema, account, port và datadir trước ghi; không dùng database phát triển hoặc production. Credentials ngẫu nhiên chỉ trong file ignored. Không đặt `CI=true` để vượt guard cũ.

Ba bài SKIP giữ nguyên cổng chạy chuyên biệt: routing acceptance chỉ dành cho GitHub CI, fresh-routing seed acceptance, PR #2 history privacy opt-in. Bài kiểm tra mới đã kiểm tra riêng history privacy, phạm vi đội, chuyển giao và phân trang; không dùng kết quả này để tuyên bố ba bài bị skip đã chạy. Chưa chạy toàn bộ các Playwright suite lịch sử trong CI.

Hồi quy MySQL đã thực thi upload/download ảnh thật, kiểm tra ownership, phiên tồn tại qua đóng pool và restart Express, SLA idempotent, outbox retry, role management và ticket workflow. Một bài cũ cho phép ACK trước khi nhận việc được sửa thành: từ chối agent chưa phụ trách, nhận việc hợp lệ, rồi ACK; vẫn kiểm tra các tác động ACK/public reply/internal note riêng biệt.

Các ca mới bao gồm IDOR giữa conversation/ticket, Admin ngoài DM, spoof sender/role, stale session, membership/role/status revoke, archive, unique concurrent opening, retry UUID, pagination/read cursor/receipt, quota/rate limit, XSS trả dạng text, privacy API/CSV/AI. Có bài tái hiện chuyển giao đúng lúc gửi tin: khóa và snapshot phải đọc assignee mới sau khi chờ; agent cũ không được ghi tin sau handoff.

### Browser Edge với dữ liệu tổng hợp

Main agent đã đi qua: END_USER tạo ticket → Admin chuyển đúng đội → agent ACK/bắt đầu → public reply + internal note → người dùng nhận cập nhật và trả lời → chat hai chiều → resolve → người dùng mở lại → resolve lần hai → người dùng xác nhận đóng → chat chỉ đọc, lịch sử còn nguyên. Internal note không xuất hiện trong DOM hoặc history public. Trợ lý nhận context ticket cá nhân và thông báo fallback thực tế.

Các phiên role của harness dùng session thật và MySQL thật với tài khoản tổng hợp, **không phải đăng nhập Google thật**. Không có bypass trong ứng dụng production; helper không nằm trong runtime release. Kiểm tra ảnh qua file chooser Edge bị gián đoạn ở công cụ nên không ghi browser-upload PASS; luồng upload HTTP/MySQL độc lập đã PASS.

Ảnh desktop 1440×900, tablet 768×1024, phone 390×844 đã được xem trực tiếp. Có kiểm tra reflow hẹp 720px; chưa xác nhận browser zoom 200% bằng giao diện trình duyệt. Không suy ra khả năng bàn phím hoàn chỉnh, tải đồng thời lớn hay chất lượng mạng di động từ screenshot.

Review hình ảnh độc lập `/root/role_ui_visual_review`: **8/10** sau sửa lỗi lề mobile, CTA tablet, tương phản hover tối và bỏ assistant nổi trong chat. Review UX độc lập `/root/role_ui_ux_review` tự chọn đường tạo yêu cầu/bổ sung phản hồi/chuyển chat và quay lại hồ sơ: hoàn tất, không có blocker. Còn góp ý nhỏ: mã kỹ thuật dài và số ticket trong header chat chưa đồng nhất; mật độ bộ lọc staff, vị trí assistant trên portal có thể cải thiện. Review screenshot không chứng minh tương tác; root đã kiểm tra luồng riêng.

### Bằng chứng giao diện

Ảnh cũ dưới đây là bản preview tổng hợp trước khi mở rộng thiết kế conversation, không phải ảnh nghiệm thu production:

![Preview chat cũ](../screenshots/production-improvements/chat-desktop.jpg)

Ảnh mới dùng dữ liệu tổng hợp, ứng dụng build thật và MySQL riêng:

![Cổng hỗ trợ END_USER](../screenshots/production-improvements/portal-final.jpg)

![Chat theo ticket, nền tối](../screenshots/production-improvements/chat-dark-final.jpg)

![Chat điện thoại](../screenshots/production-improvements/chat-mobile-final.jpg)

Thêm ảnh: [portal tablet](../screenshots/production-improvements/portal-tablet-final.jpg), [portal mobile](../screenshots/production-improvements/portal-mobile-final.jpg), [bảng hồ sơ Admin](../screenshots/production-improvements/admin-ticket-table.jpg), [Kanban Admin](../screenshots/production-improvements/admin-kanban.jpg), [workspace agent](../screenshots/production-improvements/agent-workspace.jpg). Ba ảnh staff cuối là bằng chứng trung gian của lượt kiểm thử, chưa chụp lại sau mọi sửa nhỏ.

Log cục bộ ignored: `work/production-improvements/backend-final.log`, `frontend-final.log`, `mysql-regression-final.log`, `build-final.log`, `azure-candidate-final.log`, `azure-production-build-final.log`, `production-verification-final.log`, `azure-stage-final.log`, `role-visual-review.md`, `role-ux-review.md`. Manifest/hash ở `candidate.json`; không chứa credentials. Không đưa file env, token harness, upload hay datadir kiểm thử vào Git.

## 6. Production và tài nguyên

| Hạng mục | Đã xác minh |
| --- | --- |
| Main local và GitHub | `f8074266128f3e84d71138ae3ad6a14cbd63a59e` |
| Release đang chạy | `f8074266128f-improvements-20261202T203311Z` |
| Release đã kích hoạt | `f8074266128f-improvements-20261202T203311Z` |
| Candidate backend | `/opt/sihdesk/releases/f8074266128f-improvements-20261202T203311Z` |
| Candidate frontend | `/var/www/sihdesk/releases/f8074266128f-improvements-20261202T203311Z` |
| Production DB sau deploy | 14 migration; 0 ticket; 2 Admin + 1 Agent + 5 End User; 10 tin legacy giữ nguyên |
| nginx / mysql / sihdesk | active; NRestarts=0 tại lần đo |
| Cổng DB/API | Vẫn loopback, không thêm cổng Internet |
| Gói runtime | Đã prune devDependencies; helper test không được stage vào runtime |

Build cuối đã dùng tường minh `NODE_ENV=production`. Bản build trong chế độ test trước đó được chuyển sang thư mục lưu riêng chưa phục vụ; không dùng làm frontend ứng viên. `current` backend/frontend và số migration production được đối chiếu lại sau stage: vẫn giữ bản cũ và 11 migration.

RAM trước kiểm thử Azure: sihdesk khoảng 147 MiB, available toàn máy khoảng 478 MiB; swap dùng khoảng 361 MiB. Build production cuối peak khoảng **454 MiB**, 24,93 giây kể cả thời gian wrapper; frontend test một worker khoảng 197 MiB. Sau kiểm thử available khoảng 639 MiB, swap khoảng 459 MiB; một phần bộ nhớ service đã bị đưa ra swap. Số MemoryCurrent thấp sau build không phải bằng chứng tối ưu runtime. Chưa có số đo runtime bản mới dưới tải vì chưa kích hoạt. Không tạo Azure resource/upgrade hoặc thay region/DNS.

Đề nghị các lần cập nhật sau build trong môi trường Linux tách biệt/CI có đúng lockfile rồi chuyển artifact, để VM nhỏ tập trung phục vụ. Không tự thêm runner trả phí. Cảnh báo bundle lớn (entry và three.js cũ) còn tồn tại; chưa đổi stack hoặc thư viện chart trong scope này.

## 7. Kích hoạt, rollback và bảo trì

Đã được chủ dự án duyệt và thực hiện **migration 012–014 + kích hoạt release**. Quy trình dùng cho lần triển khai này:

1. Kiểm tra lại release/hash, trạng thái DB, khoảng trống đĩa, dịch vụ và đích symlink; giữ nguyên env/secret riêng của production.
2. Script khóa các API chat tổng đã nghỉ ở Nginx, kiểm tra cấu hình và reload, để không có legacy write lọt giữa import và chuyển phiên bản. Chat cũ tạm không dùng trong bước này.
3. Chạy backup service; không tiếp tục nếu backup lỗi. Chạy migration với account DDL riêng trong systemd transient được hạn chế quyền/bộ nhớ. Không seed.
4. Chuyển backend, kiểm tra ready; chuyển frontend; chạy smoke HTTPS. Nếu lỗi sau khi bắt đầu đổi symlink, phục hồi cả hai symlink cũ và restart. Không chạy migration down/restore SQL tự động.
5. Duy trì guard chặn global chat cả khi rollback code: chat cũ có thể tạm không hoạt động, tránh mở lại feed có phạm vi không an toàn. Schema và lịch sử mới vẫn còn để điều tra.
6. Nghiệm thu Google thật sau deploy với tài khoản được chủ dự án chỉ định cho ba role; không tự nâng role của roster thành IT_AGENT chỉ để test. Đo lại RAM, swap, latency và lỗi trong journal không có secret.

Script đã soạn và kiểm tra cú pháp: `deploy/azure/reviewed-candidate.sh`. Lệnh kích hoạt **đã chạy thành công**; không chạy lại chỉ để kiểm tra trạng thái:

```bash
bash ~/apps/sihdesk-candidates/f8074266128f-improvements-20261202T203311Z/deploy/azure/reviewed-candidate.sh activate \
  "$HOME/apps/sihdesk-candidates/f8074266128f-improvements-20261202T203311Z" \
  f8074266128f-improvements-20261202T203311Z --apply-reviewed-migrations
```

Không chạy `install-services.sh` lại cho một site HTTPS đang hoạt động vì đó là script bootstrap HTTP. Updater thông thường chỉ dùng sau khi code production được review/commit/push vào main và checkout VM sạch; checkout hiện có diff từ đợt deploy đầu, không reset/stash tự động. Rà bí mật và chọn đúng file trước khi publish; các ảnh cũ/untracked và migration-pending không liên quan được giữ nguyên.

Backup/monitoring/timer có sẵn vẫn được giữ. Chưa rehearsal khôi phục backup sang máy khác, chưa có bản backup off-VM; chưa thể tuyên bố disaster recovery đã nghiệm thu. Script rollback chưa được kích hoạt trên production trong giai đoạn này. SMTP vẫn chưa được cấu hình; outbox test dùng transport kiểm thử, không chứng minh gửi email thật.

## 8. Google OAuth và việc cần chủ dự án duyệt

Client hiện có tiếp tục dùng origin `https://sihdesk.tech`, callback `https://sihdesk.tech/api/v1/auth/google/callback`; không cần tạo lại client chỉ vì đổi domain branding. Ứng dụng chỉ yêu cầu scope đăng nhập cơ bản `openid email profile`.

**Không coi danh sách bảy test user của Google là tường cấp quyền hệ thống.** Google ghi rõ ngoại lệ với các scope đăng nhập cơ bản: user không nhất thiết phải nằm trong trusted list. Vì vậy tài khoản khác có thể tới callback; bản mới chỉ tạo yêu cầu chờ duyệt, không tự cấp truy cập. [Quy định Audience/Testing](https://support.google.com/cloud/answer/15549945).

Để publish/brand verification, chủ dự án cần duyệt tên/logo, email hỗ trợ và thông tin liên hệ vận hành, nội dung privacy/terms, thời hạn lưu/xóa dữ liệu; xác minh quyền sở hữu `sihdesk.tech` và thông tin homepage/privacy trong Google Cloud/Search Console. Các trang privacy/terms trong bản mới mới là bản nháp mô tả hành vi ứng dụng, không thay quyết định chính sách của chủ dự án. [Yêu cầu brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification). Không tự bấm Publish hoặc chấp thuận điều khoản thay chủ dự án.

Các quyết định còn chờ:

- **Đã duyệt và thực hiện:** ba migration bổ sung và kích hoạt release đã nêu; kiểm tra kết quả thực tế PASS. Không xóa/reset dữ liệu, không seed demo.
- Cho phép commit/push bộ code và tài liệu được chọn lên GitHub; hiện chưa publish.
- Nghiệm thu Google và ticket lifecycle thật cả ba role sau deploy. Production hiện đã có 1 IT_AGENT từ thao tác vận hành trước khi kích hoạt; deployment giữ nguyên role đó.
- Nếu muốn Gemini generation thật: duyệt phương án vùng/provider và chi phí riêng. Hiện dùng fallback có minh bạch.
- Duyệt chính sách/contact để hoàn tất Google production branding; không cần gửi secret vào chat.

## 9. Các nhóm file chính

- Auth/account: `authService`, `authController`, `accessRequestService/Repository`, `userService/Routes/Validator`, `authMiddleware`, `AccessPendingPage`, `UsersPage`, `ProfilePage`.
- Privacy: `privacyResponse`, `utils/privacy`, history/ticket projections, CSV export; tài liệu lịch sử đã thay email cá nhân bằng placeholder.
- Communication: migration 013/014, `conversationRepository/Service/Validator`, `chatRoutes`, `InternalChatPage`, `chat.css`, `TeamChannelAdmin`, `NotificationMenu`.
- Tickets/role UI: `ticketRepository/Service/ViewsService`, `routingService`, `ticketRoutes/Validator`, `TicketManagementPage`, `TicketDetail`, `TicketProgress`, `SupportPortal`, `AgentWorkspace`, `SupportGuides`, `App`, `AppShell` và CSS liên quan.
- AI: `helpdeskKnowledge`, `copilotContextService`, `copilotService`, `geminiClient`, `copilotValidator`, `SmartCopilotWidget`.
- Tests: unit/API hiện có, `productionImprovements`, `communicationPolicy`, hai bộ MySQL mới, hồi quy `ticketApi`, frontend role/ticket/chat/auth; launcher/harness nằm riêng trong test helpers.
- Deploy: script candidate/stage/activate, smoke, probe tích hợp, nhận credentials có giới hạn, backup/services và runbook. Giữ các thay đổi production cũ để review, không loại bỏ công việc trước đó.

SHA-256 gói source đã đối chiếu qua SSH: `6650f1b06bba57d879860b67cbe34f7b600ff52493080b1a12a864196d7da2a0`.

Manifest đầy đủ **269 file trong candidate source** ở `work/production-improvements/candidate.json`. Danh sách source candidate có cả file nền không sửa để build có thể lặp lại; không phải tất cả 269 file đều là diff mới.
