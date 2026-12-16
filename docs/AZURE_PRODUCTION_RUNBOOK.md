# Smart AI Helpdesk — vận hành Azure production

Ngày: 02–03/12/2026 (Asia/Bangkok). Domain: https://sihdesk.tech.

## Hạ tầng và giới hạn

VM hiện hữu `sihdesk-vm`, resource group `sihdesk-rg`, IP `20.24.217.81`, Ubuntu 24.04, 887 MiB RAM và swap 2 GiB. Không tạo dịch vụ Azure trả phí, không đổi SKU/disk/NSG. Chỉ triển khai trong VM đã được cấp quyền.

Frontend là static Vite build qua Nginx. Express chạy bằng user hệ thống `sihdesk` với SLA worker tích hợp sẵn của dự án, dưới systemd. Không chạy Vite dev server hay PM2. Express bind `127.0.0.1:5000`; MySQL bind `127.0.0.1:3306`. Runtime dùng tối đa 4 connection và heap Node 128 MiB; systemd MemoryHigh 200 MiB, MemoryMax 280 MiB. Build tuần tự heap 384 MiB, frontend test 1 worker; cần theo dõi RAM/swap khi chạy cùng traffic thật.

## Các đường dẫn

| Thành phần | Đường dẫn trên VM |
|---|---|
| Checkout dùng build/cập nhật | `/home/azureuser/apps/Smart-AI-Helpdesk` |
| Backend đang chạy | `/opt/sihdesk/current` → `/opt/sihdesk/releases/<release>` |
| Frontend đang phục vụ | `/var/www/sihdesk/current` → `/var/www/sihdesk/releases/<release>` |
| Node binary được pin | `/usr/local/bin/sihdesk-node` (24.23.0) |
| Runtime env | `/etc/sihdesk/runtime.env` (root:root 0600, directory 0700) |
| Migration env | `/etc/sihdesk/migration.env` (root:root 0600; chỉ migration service nạp) |
| Attachment riêng tư | `/var/lib/sihdesk/uploads` |
| Nginx site | `/etc/nginx/sites-available/sihdesk` |
| Chứng chỉ | `/etc/letsencrypt/live/sihdesk.tech/` |
| Backup local | `/var/backups/sihdesk/<UTC timestamp>/` (root only) |
| Lấy mẫu availability | `/var/lib/sihdesk/server/monitoring/azure-availability.jsonl` |

Tài khoản MySQL runtime `sih_prod_app@127.0.0.1` chỉ có SELECT/INSERT/UPDATE/DELETE trên `smart_it_helpdesk_prod.*`. Migration dùng account riêng `sih_prod_migrate@127.0.0.1` với CREATE/ALTER/INDEX/REFERENCES và DML cùng schema. Không có quyền toàn server hoặc GRANT OPTION. Không dùng account root trong ứng dụng. Secrets được sinh trực tiếp trên VM, không nằm trong checkout hoặc output triển khai.

## Google OAuth và Gemini

Trong Google Auth Platform, cấu hình Web client:

- Authorized JavaScript origin: `https://sihdesk.tech`.
- Authorized redirect URI: `https://sihdesk.tech/api/v1/auth/google/callback`.
- Authorized domain nếu được yêu cầu: `sihdesk.tech`.
- Khi Audience đang Testing, thêm từng tài khoản approved vào Test users. Bootstrap chỉ cho phép ADMIN do owner chỉ định; các tài khoản còn lại cần được Admin phê duyệt qua UI. Không copy các tài khoản thử nghiệm development vào production.

Nhập secrets trong terminal SSH riêng của owner:

```powershell
ssh -t -i "C:\Users\MinhNguyen\Documents\không xóa, không đụng\sihdesk-vm_key.pem" -o StrictHostKeyChecking=yes azureuser@20.24.217.81 "python3 ~/apps/Smart-AI-Helpdesk/deploy/azure/configure-integrations.py"
```

Script dùng prompt ẩn, không đặt secrets trong argv/history. Nhấn Enter giữ giá trị hiện có. Hai ô Gemini có thể để trống khi chưa bật AI. Nếu cung cấp key, chọn model thực sự có trong tài khoản, ví dụ `gemini-3.8-flash` đã được đối chiếu catalog chính thức; xác minh quyền truy cập/quota của key trước khi kết luận hoạt động. Không bật billing hoặc dịch vụ trả phí khi chưa được owner đồng ý. Runtime hiện có fallback rule-based, cache 5 phút, quota 15 lần/10 phút/user và giới hạn output 350 token.

Kiểm tra đăng nhập thật bằng tài khoản Google đã duyệt, xác nhận role, logout và login lại. Kiểm tra đủ ba vai trò cần các IT_AGENT và END_USER production được owner duyệt riêng. Không giả lập session production để báo đã nghiệm thu OAuth.

Tài liệu: [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [Gemini models](https://ai.google.dev/gemini-api/docs/models), [Models API](https://ai.google.dev/api/models).

Trong phiên triển khai, owner đã cho phép tái sử dụng đúng bốn biến integration từ `.env` laptop. `sync-local-integrations.mjs` chỉ truyền bốn giá trị qua stdin SSH tới `receive-integrations.py`; không sao chép toàn file `.env`, không đưa key lên command line. Runtime DB settings/session secret được giữ nguyên. Chỉ chạy lại công cụ này khi owner có chủ đích đồng bộ credentials.

**Giới hạn Gemini đã xác minh:** metadata model trả 200 từ laptop nhưng VM East Asia trả 400 FAILED_PRECONDITION với lỗi vị trí không hỗ trợ. East Asia là Hong Kong; Hong Kong không nằm trong [danh sách vùng Gemini API](https://ai.google.dev/gemini-api/docs/available-regions) hiện tại. Đổi model không phải cách xử lý lỗi vị trí này. Copilot dùng fallback rule-based; để bật Gemini server-side cần review vùng triển khai/tích hợp chính thức được hỗ trợ và xin duyệt trước khi tạo resource/đổi hạ tầng/phát sinh chi phí.

## Dữ liệu tham chiếu và routing

Bootstrap được review chỉ thêm bốn SLA P1–P4, bốn danh mục và sáu rule; giữ giá trị hiện có, không có ticket/comment/chat/user demo. ADMIN đầu tiên được owner chỉ định trong phiên triển khai, Google sub chỉ được bind sau callback đã xác minh.

`TICKET_ROUTING_ENABLED=false` trong lần triển khai đầu vì chưa có cấu hình đội/người thật. Sau khi Admin duyệt nhân sự, chuẩn bị và kiểm tra cấu hình nhóm/tuyến trong chức năng Routing rồi bật flag trong runtime env bằng terminal quản trị và restart. Không dùng script tạo agent thử nghiệm trong production. SLA/rule mặc định cần Admin xác nhận theo cam kết thực tế của đơn vị.

SMTP chưa được cấu hình, email worker chưa bật. In-app notification vẫn hoạt động. Để bật email, owner cần cung cấp host/port/user/password/from bằng môi trường an toàn, xác nhận chi phí/quyền gửi và kiểm tra email thực nhận trước khi kích hoạt worker riêng.

## Lệnh kiểm tra và xử lý sự cố

Các lệnh sau chạy trong terminal SSH:

```bash
systemctl is-active sihdesk nginx mysql
systemctl is-enabled sihdesk nginx mysql
sudo systemctl status sihdesk --no-pager
sudo journalctl -u sihdesk -n 100 --no-pager
curl --fail https://sihdesk.tech/api/v1/health
curl --fail https://sihdesk.tech/api/v1/ready
ss -lnt
free -m
df -h /
sudo nginx -t
```

Restart ứng dụng: `sudo systemctl restart sihdesk`. Nginx chỉ reload sau `sudo nginx -t`. Không chạy thêm `worker:sla` song song với service hiện tại; service đã có một SLA worker. Sau lỗi memory/OOM, xem `journalctl`, workload và pool trước khi cân nhắc nâng máy; nâng cấp cần owner đồng ý.

OAuth hiện luôn hiện màn chọn account. Chọn đúng email trong allowlist production; có tài khoản Google trong browser chưa đồng nghĩa tài khoản được cấp quyền vào ứng dụng. Callback lỗi chỉ ghi mã đã lọc vào journal. Access log tại `/var/log/nginx/sihdesk-access.log` dùng `$uri`, không ghi query string, cookie hoặc body. Static CSS/JS/JSON/SVG được gzip khi client hỗ trợ.

## HTTPS, backup và monitoring

`certbot.timer` thực hiện tự gia hạn. Hook chỉ reload Nginx sau khi syntax check đạt. Kiểm tra:

```bash
sudo certbot certificates
sudo certbot renew --dry-run --cert-name sihdesk.tech
systemctl list-timers certbot.timer sihdesk-backup.timer sihdesk-monitor.timer
```

`sihdesk-backup.timer` chạy khoảng 02:30 giờ Việt Nam/Bangkok mỗi ngày (19:30 UTC), có bù lịch sau khi máy offline. Backup chứa SQL single-transaction, upload, env và đường dẫn release; tất cả root-only. Tạo thêm bản backup: `sudo systemctl start sihdesk-backup.service`. Kiểm tra gzip/checksum, dung lượng và log định kỳ. Không tự xóa backup hoặc reset database. Theo dõi dung lượng và quyết định retention cùng owner.

Backup trên cùng SSD chưa bảo vệ được trước mất VM/ổ đĩa. Owner cần chọn nơi lưu ngoài VM và cơ chế mã hóa/kiểm soát truy cập trước khi triển khai bản sao off-VM. Chưa có diễn tập restore độc lập; không restore thử trên database production. SQL và upload được chụp tuần tự, vì vậy cần kế hoạch bảo trì phù hợp khi kiểm tra tính nhất quán với traffic ghi thật.

`sihdesk-monitor.timer` ghi health/ready/web mỗi phút từ VM. Đây là mẫu quan sát cùng máy, chưa thay thế external monitoring và chưa chứng minh uptime 99%. Lịch business hours mặc định cần owner xác nhận. Log nằm ngoài webroot.

Session cleanup có lệnh dry-run trong source. Chưa bật tự động xóa session/retention dữ liệu; mọi chính sách xóa cần owner duyệt.

## Quy trình cập nhật từ GitHub

Source triển khai đầu là `f807426` cộng bản sửa production đã kiểm thử. Các thay đổi này cần được review và đưa vào `main` trước khi chạy updater thông thường. Checkout hiện đang giữ nguyên diff để review; không reset, clean hoặc stash tự động. Task triển khai không tự commit/push source.

Sau khi main đã chứa các file production và checkout VM sạch:

```bash
cd ~/apps/Smart-AI-Helpdesk
bash deploy/azure/update-production.sh
```

Updater xác minh repo/branch/checkout sạch, fetch và fast-forward `origin/main`, kiểm tra migration còn thiếu, cài đúng lockfile, chạy tests/build tuần tự, loại devDependencies khỏi runtime, backup rồi tạo release mới bằng symlink. Release cũ được giữ lại. Script chưa được chạy với một commit tương lai trong phiên triển khai đầu.

Nếu có migration mới, script dừng để review. Chỉ sau khi owner duyệt thay đổi dữ liệu và khả năng tương thích:

```bash
bash deploy/azure/update-production.sh --apply-reviewed-migrations
```

Với migration, API dừng trước khi áp dụng. Nếu migration lỗi, không tự chạy code rollback hoặc migration down. MySQL DDL không đảm bảo rollback toàn bộ batch; cần kiểm tra trạng thái trước khi chạy lại. Không dùng `db:migrate` mặc định vì script đó chọn development; production dùng riêng `sihdesk-migrate.service`.

Rollback code: đọc `~/sihdesk-previous-backend.txt` và `~/sihdesk-previous-frontend.txt`, xác minh các đích nằm trong `/opt/sihdesk/releases/` và `/var/www/sihdesk/releases/`; chỉ trỏ lại sau khi xác nhận schema còn tương thích. Không tự restore SQL hoặc migration down. Quy trình rollback/recovery phải được thử trong môi trường độc lập trước khi được coi là đã nghiệm thu.

## Kiểm thử

`deploy/azure/smoke-production.mjs` kiểm tra public HTTPS, static asset, authentication denial, CSRF, cookie và các đường dẫn private. Cờ `--restart` kiểm tra session CSRF tồn tại qua restart; không tạo ticket demo. Việc đi qua session CSRF chưa chứng minh session Google ba vai trò hoặc toàn bộ ticket lifecycle.

Backend/frontend test không chạy destructive integration fixture trên production. Nghiệm thu Google, routing, subtasks, upload, analytics CSV, chat, Gemini và SMTP cần tài khoản/tích hợp thật được phê duyệt. Báo cáo triển khai ghi rõ kết quả thực tế và phần còn chờ.

Tham chiếu vận hành: [systemd sandbox](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html), [Certbot webroot và renewal](https://eff-certbot.readthedocs.io/en/stable/using.html).

## Release cải tiến 03/12/2026 — đã kích hoạt

Xem [báo cáo nghiệm thu](phase-reports/PRODUCTION-IMPROVEMENTS-2026-12-03.md) trước khi chạy migration 012–014 hoặc đổi release. Release `f8074266128f-improvements-20261202T203311Z` đã được chủ dự án duyệt và kích hoạt; production có 14 migration. Backup trước chuyển phiên bản đã xác minh tại `/var/backups/sihdesk/20261203T004212Z`. Script `reviewed-candidate.sh` có hai chế độ: `stage` chỉ lưu runtime/frontend, `activate` cần cờ xác nhận migration đã được chủ dự án duyệt.

Khi kích hoạt, khóa API chat tổng cũ trước backup/import; bảo toàn các tin chưa rõ phạm vi trong legacy review. Nếu lỗi sau khi đổi symlink, phục hồi cả backend/frontend, giữ schema, lịch sử và deny guard chat cũ. Không migration down hoặc restore SQL tự động. Chưa rehearsal rollback production; cần kiểm tra read-only/health và nội dung lịch sử sau deploy.

Kiểm thử không được nạp runtime.env production vào unit/frontend test. Dùng `NODE_ENV=test` và secret ngẫu nhiên riêng cho test; **build dùng tường minh `NODE_ENV=production`**. Giới hạn worker frontend bằng `--maxWorkers=1 --no-file-parallelism`, build heap 384 MiB; peak build đo khoảng 454 MiB nên ưu tiên artifact build trên Linux/CI cho các lần cập nhật sau. Không tăng VM hoặc tạo runner trả phí tự động.

Google Testing không thay allowlist ứng dụng, đặc biệt với `openid email profile`; tài khoản chưa được duyệt cần qua pending onboarding của bản mới. Gemini hiện bị giới hạn vùng từ VM, không được báo generation thành công. Giữ fallback và không tự bật billing/chuyển vùng/proxy.

Ngày 03/12/2026: SSH từ laptop bị timeout vì IP hiện tại khác allowlist cũ. Deployment được thực hiện qua Run Command có sẵn trong Azure Portal với phiên quản trị đã xác thực, không đổi firewall. Nếu dùng kênh này cho bảo trì, chỉ nhập script có phạm vi rõ, không credentials; đóng/mở pane hoặc chọn toàn bộ editor và xóa trước khi nhập script mới, kiểm tra nội dung rồi mới Run. Với SSH, chỉ cập nhật allowlist /32 khi có quyền phù hợp; không mở 22 cho toàn Internet.

## Phân tuyến production — cập nhật 03/12/2026

`TICKET_ROUTING_ENABLED=true`; cấu hình version 2 có bốn đội chuyên môn và bốn tuyến danh mục, auto_assign=true, capacity 10. Chủ dự án chọn tự chỉ định thành viên; tại lúc lưu cấu hình chưa có membership. Không báo tự giao thành công chỉ vì đã bật cờ.

Admin chọn thành viên đúng chuyên môn trong Phân tuyến & đội hỗ trợ, kiểm tra “Đang nhận việc” rồi lưu. Ticket mới có tuyến rõ sẽ tự chọn người ít ticket mở nhất trong đội và còn sức chứa. Ticket cũ không tự phân lại. Chưa có người/đủ tải vào hàng chờ đội; thiếu hoặc xung đột tuyến cần điều phối. Không đưa mọi agent vào mọi đội để vượt qua bước xác định chuyên môn.

## Ứng viên hồ sơ xử lý IT và theme — migration 015

Xem [nghiệm thu nghiệp vụ và theme](phase-reports/IT-WORKFLOW-THEME-2026-12-03.md). Chưa được phép kích hoạt chỉ dựa vào lần duyệt 012–014. Đợt này thêm một cột và hai bảng, không reset dữ liệu. Các ticket cũ giữ luồng tương thích; ticket mới sau kích hoạt cần hồ sơ và kiểm chứng trước khi ghi nhận đã xử lý.

`reviewed-candidate.sh activate` hiện yêu cầu thêm đối chiếu chính xác danh sách migration đang chờ, ví dụ sau khi được duyệt: `--apply-reviewed-migrations --expected-pending=20261203000015_add_ticket_work_records.js`. Script dừng trước backup/migrate nếu danh sách thực tế khác bản được duyệt. Chế độ `stage` vẫn không migrate, không đổi release đang chạy.

## Kích hoạt 2.0 sau khi chủ dự án phê duyệt

Candidate hiện hành và checksum nằm trong [checkpoint](IMPLEMENTATION_STATUS.md) và `work/release-2.0/candidate.json`. Lấy đúng 12 tên tệp theo phần preflight và đối chiếu lần cuối với `knex_migrations`. Script `reviewed-candidate.sh activate` yêu cầu ID, đường dẫn thư mục source đã xác minh, cờ xác nhận migration và danh sách chính xác truyền dưới dạng CSV. Chỉ chạy sau khi người duyệt xác nhận cả ID lẫn danh sách. Bản ứng viên kiểm checksum, gzip và tar của backup vừa tạo trước khi chạy migration. Sau migration, script kiểm đủ tên migration và lock Knex trước khi chuyển backend/frontend. Phiên migration giới hạn chờ metadata lock 10 giây, process tối đa 180 giây và bộ nhớ 200 MiB.

Kiểm tra transaction dài hoặc metadata lock đang chờ trước khi bắt đầu. Lên lịch vào lúc ít ghi, vì `ALTER TABLE` và khóa ngoại có thể chặn ghi dù bảng nhỏ. Kết quả thử với dữ liệu snapshot trên MySQL 8.0.46 đạt trong 15 giây. Đo này chỉ phản ánh snapshot và máy rehearsal. [Cơ chế metadata lock trong MySQL 8.0](https://dev.mysql.com/doc/refman/8.0/en/metadata-locking.html).

Nếu lỗi xảy ra khi đang migrate, giữ nguyên bản đang phục vụ, xác định câu DDL cuối và lưu kết quả kiểm cấu trúc. Đối chiếu `SHOW CREATE TABLE`, `information_schema.columns`, `statistics` và `key_column_usage` với thứ tự DDL từ đúng gói. Mỗi câu DDL có thể đã commit độc lập. Nếu migration chưa được ghi nhận, so cấu trúc thực tế trước khi bỏ qua phần đã áp dụng và chạy tiếp phần còn thiếu bằng runner đã review. Knex phải tự ghi lịch sử sau khi thành công. Nếu cấu trúc thực tế khác rehearsal hoặc chưa rõ câu nào đã chạy, dừng tại bước đó để lập và diễn tập cách khôi phục trên snapshot mới. Không tự sửa ledger, chạy `down` hoặc restore SQL production. [Atomic DDL trong MySQL 8.0](https://dev.mysql.com/doc/refman/8.0/en/atomic-ddl.html).

Diễn tập đã gây gián đoạn sau khi một phần 018 hoặc 019 đã commit và sau khi DDL 020 đã commit nhưng Knex chưa ghi nhận. Cả ba lần xác minh phần đã commit, chạy tiếp và đối chiếu schema với lần nâng sạch. Backend production cũ đã vượt qua kiểm tra đọc ba vai trò trước và sau. Bằng chứng này hỗ trợ quay lại mã sau sự cố activation. Các thao tác ghi của backend cũ sau khi dữ liệu 2.0 đã phát sinh cần được đánh giá theo tình huống trước khi cho phép ghi lại.

Trước kích hoạt kiểm tra backup mới, SHA-256 candidate và danh tính database. Sau kích hoạt kiểm tra cả theme và lưu hồ sơ bằng tài khoản thật được phép; không tạo demo production. Không phát sinh dịch vụ hoặc billing mới cho tính năng này.


## Kết thúc vận hành — 17/12/2026

Website đã dừng, VM sihdesk-vm xác nhận Stopped (deallocated). Backup cuối đã xác minh tại /var/backups/sihdesk/20261216T200101Z. Khi khôi phục cần kiểm tra trạng thái dữ liệu, cấu hình runtime và domain trước khi khởi động lại ứng dụng. Storage và public IP còn được lưu giữ và có thể tiếp tục phát sinh phí. Chi tiết trong HANDOFF.md.
