# Báo cáo triển khai Azure — Smart AI Helpdesk

Ngày thực hiện: 02–03/12/2026 (Asia/Bangkok).

**Trạng thái: PARTIAL — hạ tầng và ứng dụng đã chạy qua HTTPS; OAuth đã cấu hình, chờ nghiệm thu đăng nhập thật; Gemini bị giới hạn vùng từ VM.**

## Kết quả đã xác minh

| Hạng mục | Kết quả |
|---|---|
| Public URL | https://sihdesk.tech/login mở được trong trình duyệt thật, không ghi nhận lỗi console trong lần kiểm tra |
| Source | `main`, base `f8074266128f`, cộng các bản sửa production nêu dưới; chưa commit/push các bản sửa này |
| Release | `/opt/sihdesk/releases/f8074266128f-20261202T170659Z` và frontend tương ứng; symlink `current`; release đầu giữ lại để review/rollback code |
| SSH | Kết nối bằng key owner cung cấp, `StrictHostKeyChecking=yes`; không đọc/in nội dung key |
| DNS | Cloudflare và Google DNS cùng trả A `20.24.217.81`; AAAA không có |
| TLS | Let's Encrypt cho `sihdesk.tech`, hạn 02/03/2027; HTTP → HTTPS 308; Certbot timer enabled |
| Gia hạn HTTPS | `certbot renew --dry-run --run-deploy-hooks --cert-name sihdesk.tech` PASS; Nginx reload hook syntax PASS |
| API | Public health 200 `UP`, readiness 200 `READY` |
| Process | systemd `sihdesk`, user/group riêng, tự restart khi lỗi và enabled khi boot; SLA worker tích hợp một instance |
| MySQL | Schema `smart_it_helpdesk_prod`, 11 migration đã được ghi nhận; danh tính migration xác minh đúng `sih_prod_migrate@127.0.0.1` |
| Reference/bootstrap | 1 ADMIN owner duyệt, 4 danh mục, 6 rule, 4 SLA P1–P4; 0 ticket |
| Network | Express `127.0.0.1:5000`, MySQL `127.0.0.1:3306` và X Protocol loopback; không mở public cổng backend/DB |
| Secrets | `/etc/sihdesk` root:root 0700; runtime/migration env root:root 0600; migration credentials không nạp vào service web |
| Cookie/CSRF | Cookie Secure/HttpOnly/SameSite=Lax; thiếu token hoặc Origin lạ bị từ chối 403 |
| OAuth | Đã truyền đúng bốn biến integration qua SSH stdin theo quyền owner; callback production cố định; endpoint trả 302 tới Google với PKCE S256, state và nonce |
| Gemini | Key/model metadata trả 200 từ laptop; từ VM trả 400 FAILED_PRECONDITION, xác nhận `User location is not supported`; fallback đã kiểm tra |
| Private paths | `.env`, `.git/config`, `server/private-uploads`, `work`, `knexfile.js`, `package.json` trả 404 |
| Access control khi chưa đăng nhập | Tickets/rules/chat trả 401 |
| Restart | Graceful shutdown, API hồi phục, session CSRF trong MySQL giữ nguyên qua restart |
| Backend tests trên Ubuntu/Node 24 | 76/76 pass, 0 fail, 0 skipped sau sửa test isolation |
| Frontend tests trên Ubuntu | 11/11 files, 30/30 tests pass, 1 worker |
| Production build trên VM | PASS, Vite 13.79 giây; main JS 279.79 kB, Three.js chunk 753.31 kB; vẫn có cảnh báo chunk >500 kB |
| Dependency audit | `npm audit --omit=dev`: 0 lỗ hổng được báo tại thời điểm kiểm tra |
| Runtime isolation | User ứng dụng không sửa được source release và không đọc được migration env |
| Backup | Hai bản local root-only (trước migration, sau bootstrap); gzip integrity pass, backup timer enabled |
| Monitoring | Timer mỗi phút ghi public health/ready/web 200; dữ liệu ngoài webroot |

## Các sửa đổi cần thiết

1. Bốn migration 004–007 nhận diện production sai thành development. Đã thêm `assertMigrationIdentity` chỉ nhận ba schema dự án và bắt buộc account migration chính xác tại `127.0.0.1`. Không nới lỏng identity gate, không dùng root để chạy migration. Test mới kiểm tra cả account runtime/wrong-host/unrelated-schema bị từ chối trước truy cập bảng ứng dụng.
2. Express bổ sung `HOST`, mặc định production loopback; production pool MySQL min 0, max mặc định 4, có kiểm tra `DB_POOL_MAX` từ 1–10.
3. Test Copilot trước đây gọi triage thật và cố kết nối database test trên VM. Đã inject triage simulator cho unit test, giữ mặc định production dùng service thật, đồng thời xác minh cache/fallback/quota không gọi model khi hết quota. Lượt đầu 75/76, lượt sửa 76/76. Không tạo database test hoặc chạy destructive fixture trên production.
4. Thêm bộ cấu hình/script trong `deploy/azure/`: systemd, Nginx, provisioning, bootstrap, nhập integrations ẩn, backup, monitoring, smoke test và updater có chốt review migration.
5. Google OAuth luôn hiện account chooser (`prompt=select_account`) để tránh tự dùng account khác với allowlist production. Callback rejection chỉ ghi mã lỗi đã lọc; không log token/claims/secret. Nginx dùng log format bỏ query string, cookie và request body, đồng thời bật gzip CSS/JS/JSON/SVG. Backend 76/76 và smoke HTTPS đã chạy lại sau thay đổi này.

Tài liệu gốc, Diagrams/Wireframe và các file untracked có sẵn được giữ nguyên. Không thay đổi local database, không chuyển dữ liệu development lên production.

## Bộ nhớ và chi phí

Giữ nguyên VM/SKU/disk Azure hiện có. Không tạo thêm tài nguyên Azure hoặc bật dịch vụ tính phí. Bộ nhớ được giới hạn cho Node runtime/test/build; một process API kèm SLA worker. Đã loại devDependencies khỏi node_modules runtime sau build. Node 24.23.0 được cài vào binary riêng của service, không phụ thuộc NVM shell khi boot.

Mẫu đo sau triển khai: service khoảng 36–38 MiB, RAM VM còn khoảng 490 MiB available, swap đã dùng khoảng 324 MiB; SSD dùng 5.6 GiB/61 GiB. Đây là snapshot lúc tải nhẹ, không phải kiểm thử tải hay cam kết phục vụ số lượng người dùng. VM Azure vẫn tiếp tục tiêu credit theo cấu hình hiện tại.

## Chờ nghiệm thu/tác vụ owner

- Google Cloud đã thêm origin/callback đúng (ảnh owner xác nhận lưu). Owner đã cấp quyền đọc và dùng lại đúng GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GEMINI_API_KEY, GEMINI_MODEL từ `.env` local. Đã truyền bốn giá trị bằng SSH stdin, không copy `.env`, không đưa secrets vào argv/log, giữ nguyên DB/session settings production. Runtime đã restart; OAuth 302 và thông số PKCE/state/nonce/callback đạt. Google vẫn ở chế độ Testing; nghiệm thu callback/login thật còn chờ người dùng đăng nhập.
- Browser thực tế đã đi tới Google account chooser; account đang có trong browser khác ADMIN production được owner chọn. Lượt tự đăng nhập trước trả LOGIN_REJECTED; không tự cấp quyền account đó. Cần owner đăng nhập đúng ADMIN để hoàn tất nghiệm thu. Không lưu auth code hoặc state vào báo cáo.
- Google login đủ ADMIN/IT_AGENT/END_USER, tạo/ACK/reply/resolve/close/reopen, upload/download riêng tư, routing/subtasks, analytics CSV, duplicate warning và chat cần nghiệm thu bằng tài khoản production được duyệt. Chưa giả lập login hoặc session role trên production để gắn nhãn PASS.
- Routing flag đang false do chưa có đội/người thật được review; không chuyển synthetic agents từ development. SLA/rule khởi tạo cần Admin xác nhận giá trị vận hành.
- Gemini key/model `gemini-3.8-flash` đã nhập. Metadata 200 từ laptop xác nhận key/model có thể truy cập; VM trả 400 FAILED_PRECONDITION và cờ xác nhận nguyên nhân vị trí không hỗ trợ. Chưa sinh được nội dung Gemini từ VM. East Asia ở Hong Kong theo Microsoft và Hong Kong không nằm trong danh sách Gemini API hỗ trợ hiện tại. Copilot fallback đã kiểm tra với phản hồi lỗi provider. Không dùng proxy, bật billing, đổi vùng VM hoặc tạo dịch vụ mới. Nếu muốn Gemini hoạt động server-side, cần owner duyệt phương án vùng/tích hợp được nhà cung cấp hỗ trợ và chi phí tương ứng trước. [Azure regions](https://learn.microsoft.com/en-us/azure/reliability/regions-list), [Gemini regions](https://ai.google.dev/gemini-api/docs/available-regions).
- SMTP chưa cấu hình, email worker chưa chạy; notification trong ứng dụng vẫn được triển khai theo source.
- Gia hạn TLS dry-run và deploy hook đã hoàn tất thành công; lượt chạy có thời gian chờ ngẫu nhiên 470 giây của Certbot.
- Service được enabled và đã thử restart ứng dụng. Chưa reboot toàn VM trong phiên triển khai.
- Backup mới ở cùng SSD; chưa có off-VM copy hoặc restore rehearsal độc lập. Chưa có load test production, external monitoring hay đủ dữ liệu công bố uptime 99%.
- Updater đã soạn và review nhưng chưa thực hiện với commit tương lai. Source VM và workspace còn giữ các bản sửa production chưa publish, nên updater chủ động dừng khi checkout chưa sạch. Không tự reset/stash/commit/push.

## Hướng dẫn bàn giao

Xem [AZURE_PRODUCTION_RUNBOOK.md](../AZURE_PRODUCTION_RUNBOOK.md) cho vị trí cấu hình, nhập OAuth/Gemini an toàn, DNS/HTTPS, backup/monitor, cập nhật website và xử lý lỗi/rollback. Các cấu hình có thể review trong `deploy/azure/`.

Tham chiếu: [Node.js LTS](https://nodejs.org/en/about/previous-releases), [systemd isolation](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html), [Certbot](https://eff-certbot.readthedocs.io/en/stable/using.html), [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server).
