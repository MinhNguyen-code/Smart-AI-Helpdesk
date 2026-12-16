# Smart AI Helpdesk 2.0

> **Dự án đã hoàn tất và bảo vệ xong theo xác nhận của chủ dự án ngày 17/12/2026.** Website production đã được dừng. Azure xác nhận VM ở trạng thái **Stopped (deallocated)**. Mã nguồn được lưu để tham khảo, đối chiếu ASM và chạy lại trên localhost theo mục 7.
>
> Backup kết thúc dự án đã xác minh trên ổ đĩa VM. Ổ đĩa và IP công cộng vẫn được lưu giữ, có thể tiếp tục phát sinh phí hạ tầng. Các kết quả nghiệm thu và ảnh production phía dưới là bằng chứng lịch sử của những lượt chạy được ghi ngày.

Smart AI Helpdesk hỗ trợ sinh viên, giảng viên và nhân viên IT đi từ **“tôi gặp lỗi”** đến **“ai đang xử lý, trong bao lâu và kết quả ra sao?”**. Khi người dùng mô tả sự cố, ứng dụng gợi ý bước tự kiểm tra ngay trong biểu mẫu. Nếu vẫn cần IT, họ gửi cùng nội dung đó thành ticket. Kỹ thuật viên nhận được triệu chứng và ngữ cảnh được chia sẻ. Quản trị viên nhìn thấy việc tồn đọng, ticket quá hạn và các nhóm sự cố cần điều tra.

**Bản mã tham chiếu cho ASM** là commit `92bd0e3` trên nhánh `codex/reviewed-helpdesk-2026-12-09`. Khi trích dẫn, ghi cả commit, ngày kiểm tra và môi trường. Khi minh họa giao diện, ghi thêm vai trò của người đang đăng nhập. [Mở bản mã cố định trên GitHub](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/tree/92bd0e3f4ff6a507cdc36322d7346e2d12e7a7bf)

## 1. Bài toán và giá trị đối với từng người dùng

Ví dụ, một sinh viên không vào được Wi-Fi trong phòng học. Thông tin “chỉ máy của tôi bị lỗi” giúp chọn bước kiểm tra khác với “cả phòng mất kết nối”. Nếu phải nhờ IT, cùng một ticket giữ mô tả, phạm vi ảnh hưởng, quyết định ưu tiên, người phụ trách, hai thời hạn SLA và lịch sử xử lý. Nhờ đó, người dùng có thể theo dõi yêu cầu còn quản trị viên có thể truy ngược từ số liệu báo cáo về quy tắc tạo ra số liệu đó.

| Vai trò | Quyết định cần đưa ra | Sản phẩm giúp gì |
|---|---|---|
| Người gửi (`END_USER`) | Có thể tự khắc phục hay cần nhờ IT? | Xem hướng dẫn theo triệu chứng, gửi thẳng khi cần, theo dõi ticket của mình và phản hồi kỹ thuật viên. Người gửi quyết định chia sẻ kết quả chẩn đoán. |
| Kỹ thuật viên (`IT_AGENT`) | Việc nào thuộc phạm vi của mình và cần làm trước? | Xem việc được giao và hàng chờ của đội, đọc căn cứ ưu tiên và hạn SLA, tiếp nhận, trao đổi với người gửi, ghi kết quả xử lý. |
| Quản trị viên (`ADMIN`) | Đội nào cần điều phối? Dịch vụ đang có vấn đề gì? | Xem hàng chờ, quy tắc và SLA. Dùng báo cáo theo kỳ để đánh giá thời gian xử lý và loại sự cố xuất hiện nhiều. |

Với chủ đề **Human-Centred Computing**, có thể phân tích quyền gửi thẳng, lựa chọn chia sẻ dữ liệu, màn hình theo vai trò và khả năng sử dụng khi AI gián đoạn. Với **Reliability Engineering**, có thể phân tích thời hạn, cảnh báo, khả năng truy vết và phép đo hiệu năng. Muốn kết luận sản phẩm *thực sự giảm* thời gian chờ của người dùng, cần thêm dữ liệu trước–sau hoặc nghiên cứu người dùng. [Đặc tả sản phẩm](docs/PROJECT_SPEC.md) · [Ma trận phân quyền](docs/ROLE_PERMISSION_MATRIX.md)

## 2. Đối chiếu năm yêu cầu cốt lõi của ASM

Các mã FR dưới đây là nhãn tra cứu cho README. Khi đưa vào ASM, hãy ghép chúng với mã tiêu chí trong đề bài của môn học.

| Mã | Yêu cầu và hành vi có thể quan sát | Vị trí đối chiếu |
|---|---|---|
| FR-01 | **Gửi ticket.** Người dùng điền tiêu đề, triệu chứng, mức ảnh hưởng và có thể đính kèm ảnh. Sau khi gửi thành công, ghi lại mã ticket và tìm chính mã đó trong danh sách của người gửi. | [Biểu mẫu](src/features/tickets/CreateTicket.jsx) · [API ticket](server/src/routes/ticketRoutes.js) · [Kiểm thử tạo ticket](src/features/tickets/TicketCreation.test.jsx) |
| FR-02 | **Ưu tiên tự động.** Hệ thống so khớp nội dung với quy tắc đang bật, xét mức ảnh hưởng, gán P1–P4 và lưu căn cứ. Trong demo, kiểm tra mức đã gán cùng từ khóa thực sự khớp. | [Thuật toán](server/src/policies/ticketPolicy.js) · [Các ca kiểm thử](server/tests/unit/ticketPolicy.test.js) · [Đặc tả Auto-Triage](docs/AUTO_TRIAGE_V2_SPEC.md) |
| FR-03 | **Theo dõi tiến độ.** Kỹ thuật viên tiếp nhận, xử lý rồi ghi kết quả. Trên Kanban, theo dõi cùng mã ticket qua Mới → Đang xử lý → Đã xong. Trong chế độ năm trạng thái, Đang xử lý bao gồm chờ người dùng, Đã xong bao gồm đã giải quyết và đã đóng. | [Quy tắc chuyển trạng thái](server/src/policies/ticketStateMachine.js) · [Đặc tả workflow](docs/TICKET_WORKFLOW_SPEC.md) · [Kiểm thử workflow](server/tests/unit/ticketWorkflow.test.js) |
| FR-04 | **Cảnh báo quá hạn.** Worker kiểm tra hạn phản hồi và hạn giải quyết. Có thể mở ticket demo đã quá hạn phản hồi dù vẫn còn thời gian giải quyết, rồi đối chiếu với thông báo của người có quyền nhận. | [Worker SLA](server/src/workers/slaWorker.js) · [Dịch vụ SLA](server/src/services/slaService.js) · [Kiểm thử trên MySQL](server/tests/integration/coreValue.mysql.test.js) |
| FR-05 | **Báo cáo thống kê.** Admin chọn kỳ tại `/dashboard`, đọc thời gian xử lý trung bình của sự cố, số mẫu đủ điều kiện và tỷ trọng theo loại. Có thể xuất CSV để đối chiếu. | [Giao diện báo cáo](src/features/dashboard/RealDashboard.jsx) · [Truy vấn tổng hợp](server/src/repositories/analyticsRepository.js) · [Kiểm thử báo cáo](src/features/dashboard/RealDashboard.test.jsx) |

## 3. Tự động hóa và vai trò của AI

| Thời điểm | Cơ chế | Kết quả và quyền quyết định |
|---|---|---|
| Đang điền ticket | Trình duyệt đối chiếu tiêu đề và mô tả với kịch bản tự hỗ trợ. Nếu thiếu dấu hiệu hoặc các nhóm đồng điểm, ứng dụng đưa ra bước kiểm tra chung. | Gợi ý xuất hiện ngay. Người dùng có thể thử, đánh dấu đã tự xử lý hoặc gửi thẳng. [Kịch bản](shared/selfHelpRecipes.js) · [Giao diện và logic chọn gợi ý](src/features/tickets/TicketSelfHelp.jsx) |
| Muốn được giải thích thêm | Người dùng mở mục Gemini và chọn **Đồng ý gửi tiêu đề tới Gemini**. Biểu mẫu này gửi tiêu đề hiện tại làm câu hỏi. | Người dùng có thể tiếp tục gửi ticket trong lúc chờ. Nếu nhà cung cấp lỗi, hướng dẫn cục bộ vẫn hiển thị. [Kiểm thử đồng ý và fallback](src/features/tickets/TicketSelfHelp.test.jsx) |
| Đã gửi ticket | Backend chuẩn hóa tiếng Việt, kiểm tra cụm từ, từ đồng nghĩa và khớp gần đúng có giới hạn. Ảnh hưởng toàn tổ chức đưa ticket lên P1. Khi không có quy tắc khớp và không thuộc trường hợp này, mức mặc định là P3. Khớp gần đúng đơn thuần không đủ để tự nâng P1. | Bằng chứng `priority_evidence` cho phép giải thích quyết định ở thời điểm tạo. [Chính sách ưu tiên](server/src/policies/ticketPolicy.js) |
| Điều phối và theo dõi | Khi bật phân tuyến, hệ thống chọn đội theo cấu hình, rồi chọn thành viên đủ điều kiện nhận việc theo tải. Nếu chưa có người phù hợp, ticket có thể chờ ở đội. Worker theo dõi các mốc SLA. | Kỹ thuật viên vẫn phải tiếp nhận, trao đổi và xác nhận kết quả thực tế. [Chính sách phân tuyến](server/src/policies/routingPolicy.js) · [Đặc tả đội hỗ trợ](docs/TICKET_ROUTING_SPEC.md) |
| Agent hoặc Admin cần phân tích | Copilot xây dựng ngữ cảnh trong phạm vi vai trò. Agent có thể xin gợi ý câu hỏi hoặc bản nháp phản hồi. Admin có thể yêu cầu giải thích số liệu tổng hợp của kỳ báo cáo. | Người có quyền kiểm tra rồi quyết định gửi phản hồi hoặc thay đổi hồ sơ. MTTR, tỷ lệ theo loại và số ticket quá hạn do SQL tính. [Ngữ cảnh Copilot](server/src/services/copilotContextService.js) · [Kiểm thử phân quyền ngữ cảnh](server/tests/integration/copilotContext.mysql.test.js) |

**Điểm đáng trình bày khi bảo vệ:** hãy điền ticket Wi-Fi và chỉ ra đúng hai thời điểm. Gợi ý đầu tiên xuất hiện ngay trong trình duyệt. Yêu cầu đến Gemini chỉ phát sinh sau thao tác đồng ý. Người xem có thể tự kiểm chứng sự khác biệt bằng cách mở Network trong công cụ phát triển của trình duyệt.

## 4. Kiến trúc, cơ sở dữ liệu và bảo mật

Ứng dụng dùng **lightweight modular monolith**. React 18 và Vite 7 cung cấp giao diện. Express 4 xử lý API theo lớp route, kiểm tra đầu vào, service và repository. Knex cùng mysql2 đọc/ghi MySQL 8. Mô hình này giữ luật nghiệp vụ tập trung và giảm số dịch vụ cần vận hành trên cấu hình Azure VM mục tiêu 2 vCPU, 1 GB RAM. [Kiến trúc hệ thống](docs/ARCHITECTURE.md) · [Phụ thuộc và lệnh dự án](package.json)

```text
Trình duyệt → HTTPS / Nginx → Express (/api/v1) → service → repository / Knex → MySQL
                                  ↑
                       kiểm tra phiên, vai trò và phạm vi hồ sơ
Worker SLA → kiểm tra các hạn trong MySQL → tạo thông báo cho người được phép nhận
```

**Dữ liệu ở đâu?** Trong cấu hình production đã triển khai, MySQL chạy trên Azure VM với schema `smart_it_helpdesk_prod`. Dev dùng `smart_it_helpdesk_new_dev`. Kiểm thử dùng `smart_it_helpdesk_new_test`. Bản demo bảo vệ dùng một instance MySQL riêng trên máy trình bày, cổng `13307`. Vì vậy cùng một giao diện có thể hiển thị số ticket khác nhau giữa demo và website. [Thiết kế dữ liệu](docs/DATABASE_DESIGN.md) · [Chính sách chọn đúng database](server/src/db/targetPolicy.js)

| Nơi lưu | Dữ liệu và cách sử dụng |
|---|---|
| `users`, `support_units`, `support_unit_memberships` | Tài khoản, vai trò và tư cách thành viên để kiểm tra quyền và chọn người có thể nhận việc. |
| `tickets`, `ticket_history`, `ticket_comments` | Nội dung, loại yêu cầu, trạng thái hiện tại, căn cứ ưu tiên, hạn, thời điểm tiếp nhận/giải quyết, lịch sử và trao đổi. |
| `priority_rules`, `sla_policies`, `categories` | Quy tắc dùng khi tạo ticket, chính sách thời hạn và danh mục dùng để phân nhóm. |
| `notifications` và kho tệp riêng | Thông báo gắn với người nhận được lưu trong MySQL. Nội dung tệp đính kèm nằm trong vùng lưu riêng trên máy chủ và được cung cấp qua API có kiểm tra quyền. |

**Một lượt đọc báo cáo.** React gọi `GET /api/v1/analytics/report` với kỳ đã chọn. Express kiểm tra quyền Admin. Repository lọc ticket theo ngày tạo, tính các số tổng hợp bằng SQL và trả JSON cho giao diện. **Một lượt ghi.** Khi gửi `POST /api/v1/tickets`, backend kiểm tra phiên và đầu vào, áp dụng quy tắc, ghi dữ liệu và trả hồ sơ đã tạo. Mã yêu cầu giúp xử lý việc người dùng thử gửi lại. [API](docs/API_SPEC.md) · [Dịch vụ ticket](server/src/services/ticketService.js) · [Schema thực thi](server/migrations)

**Bảo vệ người dùng.** Đăng nhập chính thức dùng Google OpenID Connect với PKCE, state và nonce, cùng phiên phía máy chủ. Backend kiểm tra quyền trên từng hồ sơ, phân biệt trao đổi công khai với ghi chú nội bộ và kiểm tra CSRF/Origin cho thao tác ghi. Báo cáo ASM nên dùng tài khoản, ticket và ảnh demo đã bỏ thông tin nhận dạng. [Quyền theo vai trò](docs/ROLE_PERMISSION_MATRIX.md) · [Tổng quan API và middleware](server/src/app.js)

## 5. Đọc đúng SLA, MTTA, MTTR và biểu đồ

**SLA** (*Service Level Agreement*) là cam kết mức dịch vụ. Đồ án theo dõi riêng hạn phản hồi đầu tiên và hạn giải quyết. Một ticket có thể trễ phản hồi nhưng vẫn giải quyết đúng hạn. Khi chờ người dùng, chính sách workflow năm trạng thái có thể tạm dừng đồng hồ giải quyết và cộng bù khoảng chờ khi tiếp tục. [Quy tắc vòng đời](docs/TICKET_WORKFLOW_SPEC.md)

| Chỉ số trên báo cáo | Cách đọc và mẫu số |
|---|---|
| MTTA (*Mean Time to Acknowledge*) | Trung bình `acknowledged_at − created_at` trên ticket trong kỳ có mốc tiếp nhận. Phản hồi công khai đầu tiên được đo riêng bằng `first_response_at`. |
| MTTR sự cố (*Mean Time to Resolve*) | Trung bình `resolved_at − created_at` của ticket loại `INCIDENT` có mốc giải quyết hợp lệ. Nên trích cả giá trị và số sự cố đủ mốc. |
| Tỷ lệ sự cố theo loại | Số `INCIDENT` thuộc danh mục chia tổng `INCIDENT` tạo trong kỳ. Nhóm chưa phân loại vẫn thuộc mẫu số. Yêu cầu dịch vụ `SERVICE_REQUEST` được tách khỏi phép tính này. |
| Tỷ lệ tuân thủ SLA | Trong nhóm đã giải quyết/đóng có đủ hai hạn, lấy số hồ sơ phản hồi **và** giải quyết đúng hạn chia tổng số đủ điều kiện. |
| Ticket vi phạm SLA | Đếm ticket trong kỳ có ít nhất một vi phạm. Ticket đã xử lý muộn vẫn có thể được tính. Danh sách **đang quá hạn** phục vụ xử lý các hồ sơ hiện tại. |

Kỳ của báo cáo sự cố được xác định theo `created_at` và ngày UTC. Hàng chờ trên **Tổng quan** là số đang mở ở thời điểm lấy dữ liệu. Khi so sánh hoặc chụp minh chứng, ghi rõ trang, khoảng ngày và mẫu số. [SQL định nghĩa các chỉ số](server/src/repositories/analyticsRepository.js) · [Kiểm thử analytics trên MySQL](server/tests/integration/serviceAnalytics.mysql.test.js)

**Ví dụ đọc một kết quả thật.** Lượt kiểm tra Admin ngày 07/12/2026 ghi nhận **10 sự cố**, **2 sự cố đủ mốc để tính MTTR**, MTTR **12 phút** cho kỳ 01–07/12 UTC. Con số 12 phút chỉ mô tả hai sự cố có đủ dữ liệu. Đây là ảnh chụp của một kỳ đã ghi nhận. [Checkpoint tại workspace](docs/IMPLEMENTATION_STATUS.md)

## 6. Phạm vi mở rộng

| Nhóm | Chức năng có thể đối chiếu |
|---|---|
| Tự hỗ trợ | Chẩn đoán theo nhánh, tra cứu bài tri thức đã xuất bản, bộ công cụ kiểm tra trong trình duyệt, ghi nhận kết quả và chọn chia sẻ khi chuyển thành ticket. |
| Điều hành dịch vụ | Catalog tạo `SERVICE_REQUEST` với biểu mẫu và điều kiện phê duyệt. Runbook cung cấp các bước xử lý có phiên bản. Trạng thái dịch vụ và CSAT hỗ trợ thông báo và thu nhận đánh giá của người gửi. |
| Quản lý chuyên sâu | Hồ sơ Incident/Problem liên kết các báo cáo để điều tra, quản lý thiết bị theo phạm vi, lịch hỗ trợ và chỉ số dịch vụ. Một cụm báo cáo lặp lại là tín hiệu cần điều tra, chưa đủ để kết luận nguyên nhân chung. |
| Giới hạn đã ghi nhận | Windows Diagnostic Agent thuộc mục B12 **DEFERRED**. Thiết bị thật, SMTP, Google hoặc Gemini cần bằng chứng tích hợp tương ứng nếu ASM đưa ra nhận định về chúng. |

Hai chức năng kỹ thuật đáng đối chiếu khi phân tích thiết kế:

- **Mô phỏng ưu tiên và tách việc phối hợp.** `POST /api/v1/triage/simulate` cho phép xem trước kết quả phân loại. Với ticket cần nhiều đội, thao tác `POST /api/v1/tickets/:id/tasks/auto-decompose` tạo nhiệm vụ con theo quy tắc và điều kiện nghiệp vụ. [API ticket](server/src/routes/ticketRoutes.js) · [Chính sách nhiệm vụ con](server/src/policies/subtaskPolicy.js)
- **Phát hiện cụm báo lỗi.** `GET /api/v1/analytics/hotspots` cung cấp tín hiệu khi các báo cáo tập trung trong một cửa sổ thời gian. Nhân viên IT cần đối chiếu phạm vi và triệu chứng trước khi công bố sự cố diện rộng. [API analytics](server/src/routes/analyticsRoutes.js)

Phạm vi từng batch, tiêu chí nghiệm thu và trạng thái triển khai được lưu riêng. Khi cần dẫn nguồn cho một module, bắt đầu từ đặc tả, rồi kiểm tra checkpoint và thư mục tính năng tương ứng. [Master Specification](docs/PROJECT_SPEC.md) · [Tiêu chí nghiệm thu](docs/ACCEPTANCE_CRITERIA.md) · [Các module giao diện](src/features)

## 7. Cách chạy và tái hiện khi bảo vệ

### Chạy dự án ở môi trường phát triển

1. Chuẩn bị Node.js 24.x, npm và MySQL 8.x. Tại thư mục dự án chạy `npm.cmd ci` để cài đúng phiên bản theo lockfile.
2. Khi cài lần đầu, tạo `.env` từ `.env.example`. Cấu hình tài khoản MySQL runtime/migration riêng, tên schema dev/test, session secret và thông tin Google OIDC cho luồng đăng nhập thật. Giữ giá trị thật ngoài Git và ảnh minh chứng. [Mẫu cấu hình](.env.example)
3. Chạy `npm.cmd run db:check`, kiểm tra host, schema và tài khoản. Với schema dev đã chuẩn bị và đã xác minh đúng đích, chạy `npm.cmd run db:migrate` và `npm.cmd run db:seed` nếu cần khởi tạo. Hướng dẫn này dành cho database phát triển.
4. Chạy `npm.cmd run dev` hoặc mở hai terminal, chạy riêng `npm.cmd run dev:server` và `npm.cmd run dev:client`. Backend dev đã khởi động kèm worker SLA. Thiết lập phân tuyến và workflow phải phù hợp với kịch bản cần thử. Trong mẫu cấu hình, `TICKET_ROUTING_ENABLED` mặc định tắt. Bộ demo bên dưới bật phân tuyến và workflow năm trạng thái. Mở [giao diện dev](http://localhost:5173) và [readiness của API](http://localhost:5000/api/v1/ready).

### Chạy demo dự phòng trên máy Windows của dự án

Mở `Start-Helpdesk-Demo.cmd` ở thư mục gốc. Bộ demo cần dữ liệu MySQL cô lập, dependencies và bản build đã chuẩn bị trong `work/` trên máy này. Một bản clone mới dùng hướng dẫn dev ở trên. Để mô phỏng ba người cùng lúc, mở mỗi vai trò trong một hồ sơ trình duyệt riêng. [Người gửi](http://127.0.0.1:5009/__acceptance/END_USER) · [Kỹ thuật viên](http://127.0.0.1:5009/__acceptance/IT_AGENT) · [Quản trị viên](http://127.0.0.1:5009/__acceptance/ADMIN)

| Bước demo | Điều cần chỉ trên màn hình | Minh chứng nên giữ cho ASM |
|---|---|---|
| 1. Người gửi nhập lỗi Wi-Fi và mức ảnh hưởng cá nhân. | Gợi ý tự hiện và nút gửi vẫn dùng được. Muốn diễn tập P1, thêm đúng từ khóa mà phiên demo in khi khởi động. | Ảnh biểu mẫu trước khi gửi, ghi rõ Gemini đã được bật hay chưa. |
| 2. Gửi ticket, sau đó mở cùng mã bằng Agent đúng đội. | Căn cứ ưu tiên, đội nhận, hạn phản hồi và hạn giải quyết. | Cùng mã ticket ở hai vai trò, che thông tin cá nhân. |
| 3. Agent tiếp nhận, phản hồi, ghi kết quả và giải quyết. | Người gửi thấy phản hồi công khai. Admin theo dõi đúng ticket qua ba cột Kanban. | Lịch sử chuyển trạng thái và mốc tiếp nhận/giải quyết. |
| 4. Mở mẫu `DEMO-SLA-…` mà chương trình in ra. | Đối chiếu hạn phản hồi của ticket mẫu với thông báo quá hạn. | Một ảnh ticket và một ảnh cảnh báo, cùng mã. |
| 5. Admin mở `/dashboard`, chọn kỳ chứa ca demo. | Ghi MTTR, số mẫu, nhóm sự cố và mẫu số. Dùng trang `/` để minh họa hàng chờ hiện tại. | Ảnh báo cáo kèm kỳ UTC và chú thích “dữ liệu demo”. |

Giữ cửa sổ demo mở trong buổi trình bày. Nhập `stop` vào phiên máy chủ sau khi dùng xong để dọn dữ liệu mẫu do phiên tạo.

## 8. Kiểm thử, kết quả và giới hạn khi trích dẫn

| Môi trường / mốc | Kết quả đã ghi nhận | Có thể dùng để chứng minh |
|---|---|---|
| Bản mã đối chiếu 09/12/2026, `92bd0e3` | Backend 138/138, frontend 130/130, MySQL cô lập 17/17 qua hai lượt, Edge dùng API giả lập 21/21. Build thành công, còn cảnh báo kích thước chunk Three.js. | Hành vi trong các suite đã chạy. Routing HTTP/MySQL dành cho GitHub CI, Google thật và deploy production nằm ngoài lượt này. |
| Diễn tập năm chức năng, localhost | Edge + Express + MySQL demo với phân tuyến và workflow năm trạng thái. Luồng qua ba vai trò, ticket P1, hai hạn SLA, cảnh báo mẫu và thống kê sự cố đạt 5/5 chức năng. | Luồng tích hợp trong điều kiện demo. Gemini thật từng timeout trong lượt smoke riêng. |
| Đo hiệu năng B13 trên localhost | Một lượt đọc báo cáo trên bộ dữ liệu thử nhỏ ghi 3 API request ban đầu, trong đó 1 request lấy báo cáo. LCP 252 ms. P95 của 10 lần đọc HTTP tuần tự là 28,50 ms. | Kết quả của cấu hình và tải đã mô tả. Để kết luận về VM production cần đo lại với tải và tài nguyên tương ứng. |
| Website chính thức, checkpoint 07/12/2026 | Đã xác minh Dashboard `/dashboard` bằng Admin và gợi ý trong biểu mẫu bằng END_USER ở release `…001506Z`. Giao diện Tổng quan `/` bản `…005431Z` có bằng chứng localhost, chưa có xác nhận kích hoạt trong checkpoint. | Khi dùng ảnh production, ghi đúng trang, vai trò, ngày và release đã xác minh. |

Nguồn cho các kết quả lịch sử trên là checkpoint của workspace và mốc Git cố định. Các số này thuộc những lượt chạy khác nhau. [Implementation Status](docs/IMPLEMENTATION_STATUS.md) · [Bàn giao và vị trí bằng chứng cục bộ](docs/HANDOFF.md) · [Kế hoạch kiểm thử](docs/TEST_PLAN.md)

**Lệnh tái kiểm tra** trong PowerShell, từ thư mục dự án:

```powershell
npm.cmd test
npm.cmd run test:frontend -- --maxWorkers=1
npm.cmd run build
npm.cmd run test:browser:routing
npm.cmd run test:browser:production
```

Kiểm thử MySQL sử dụng tài khoản test và fixtures có thao tác ghi/dọn dữ liệu. Xác minh `npm.cmd run db:check:test` và đúng schema `smart_it_helpdesk_new_test` trước khi chạy `npm.cmd run test:integration` với cấu hình test của dự án. Ghi ngày, commit, số pass/fail/skip và điều kiện chạy nếu đưa kết quả mới vào ASM. Một số suite còn kiểm tra cổng, đường dẫn dữ liệu và danh tính MySQL cô lập. Trên máy demo đã chuẩn bị, dùng `node work/runItsmIntegration.mjs server/tests/integration/coreValue.mysql.test.js` cho ca cốt lõi. Với CI, đối chiếu quy trình cấu hình database dành riêng cho job. [Các lệnh có trong dự án](package.json) · [Workflow CI](.github/workflows/ci.yml)

**Bằng chứng trên máy demo.** [Biên bản Edge ba vai trò](work/defense-core/golden-edge.json) ghi các bước đã kiểm tra. [Ảnh Tổng quan desktop](work/ops-release/overview-1440-light.png) và [ảnh Tổng quan mobile ở giao diện tối](work/ops-release/overview-390-dark.png) dùng dữ liệu thử nghiệm trên localhost. Khi đưa ảnh vào ASM, giữ chú thích môi trường đó.

## 9. Bản đồ tài liệu cho bài ASM

| Phần bài viết | Câu hỏi cần trả lời | Nguồn phù hợp |
|---|---|---|
| Phân tích yêu cầu | Ai gặp vấn đề gì? Tiêu chí nào cho thấy hệ thống đã giải quyết được? | [Đặc tả](docs/PROJECT_SPEC.md), [use case](Diagrams/Use%20Case.png), bảng FR-01–FR-05 ở mục 2. |
| Thiết kế | Vì sao tách giao diện, service và repository? Ai được xem/sửa dữ liệu nào? | [Kiến trúc](docs/ARCHITECTURE.md), [ERD gốc](Diagrams/Smart_IT_Helpdesk_ERD.puml), [migration hiện hành](server/migrations), [wireframe gốc](Wireframe). |
| Hiện thực | Quyết định nào do quy tắc, quyết định nào cần người xác nhận? | [Auto-Triage](docs/AUTO_TRIAGE_V2_SPEC.md), [routing](docs/TICKET_ROUTING_SPEC.md), [AI theo ngữ cảnh](server/src/services/copilotService.js). |
| Kiểm thử và đánh giá | Đã đo điều gì, trên môi trường nào, có tái hiện được không? | [Bộ ca Auto-Triage](docs/AUTO_TRIAGE_TEST_MATRIX.md), [tiêu chí nghiệm thu](docs/ACCEPTANCE_CRITERIA.md), [ngân sách hiệu năng](docs/PERFORMANCE_BUDGET.md), các kết quả ở mục 8. |
| Hạn chế và hướng phát triển | Yêu cầu nào còn thiếu bằng chứng thực địa hoặc chưa triển khai? | [Kế hoạch mở rộng](docs/MAINTENANCE_AND_EXPANSION_PLAN.md), [checkpoint kỹ thuật](docs/IMPLEMENTATION_STATUS.md). |

Khi viết một kết luận, ghép **yêu cầu → hành vi quan sát được → bằng chứng → giới hạn**. Ví dụ, để chứng minh ưu tiên tự động, giữ mô tả đầu vào, mức ảnh hưởng, quy tắc P1 của phiên demo và trường ưu tiên trên ticket vừa tạo. Ảnh Kanban chỉ có nhãn P1 sẽ thiếu căn cứ để biết nhãn đó được tạo thế nào.

Đối với người tiếp quản dự án, đọc [hướng dẫn làm việc](AGENTS.md) và [quyết định kỹ thuật dài hạn](Codex.md). Các mục ghi “workspace”, script demo và bằng chứng trong `work/` nằm trên máy dự án, có thể thiếu trong bản clone của commit tham chiếu.
