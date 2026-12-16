# Handoff — Smart AI Helpdesk 2.0

Checkpoint 06/12/2026. Đọc AGENTS → Codex → IMPLEMENTATION_STATUS → module cần thiết. Owner chấp nhận CORE-VALUE-01 trong phạm vi báo cáo, yêu cầu tiếp tục autonomous code/test/review/fix/retest/technical acceptance/checkpoint. Không owner gate từng batch; production cần phê duyệt riêng.

## Tiếp nối

B00–B11, B13, B14 và CORE-VALUE-01 TECHNICALLY_ACCEPTED trong phạm vi web/local; B14 vừa hoàn tất nghiệm thu localhost. B12 Windows Diagnostic prototype DEFERRED/P3: chưa có collector hoặc luồng nhập JSON, dữ liệu driver/network/event cần preview và consent trên máy người dùng nên không thể nghiệm thu bằng mock. Không đồng nghĩa toàn Master hoặc phê duyệt production.

B03–B06 gap review ngắn: KB reuse còn thiếu đã bổ sung B07 bằng unique article/revision/user/action/day trên CTA chẩn đoán/ticket, Admin range/formula; status lookup B04 đã dùng managed status B07; B05 không có gap material mới; B06 có CSAT, Asset/related Incident đã tích hợp B09/B08. Giữ phần đã nghiệm thu.

B07: serviceStatusService/Repository/Routes/Validator; csatService; ServiceStatusPage/TicketCsatPanel/DiagnosticServiceStatus. UNKNOWN khi chưa xác nhận; thay đổi trạng thái/note/team/audience phải xác nhận, không fake monitoring. Admin CRUD, mọi role self-subscribe, notification và dispatch kiểm audience/current active subscription generation để unsubscribe/resubscribe không hồi sinh queue cũ. Fanout set-based, capacity5000 dưới lock. Maintenance/notice immutable revisions, explicit dates/state không tự đổi service status. CSAT reporter-only sau RESOLVED/CLOSED, một row/ticket + version/UUID; reopen giữ feedback nhưng tạm loại metrics cohort.

B07 evidence: backend118/118, full frontend85/85 trước UX fixes; targeted cuối10/10 sau fixes. Full isolated SQL105PASS/4conditionalSKIP/0FAIL (109tests), build PASS. Independent security PASS; independent visual/static UX findings sửa/retest; child browser unavailable được ghi đúng. Root live CUA production build+actual isolated SQL đủ status/subscriptions/history/notifications/CSAT/readback/Admin metric/Diagnostics và ba role; Light/Dark/mobile. Draft mới/sửa/thông báo giữ trong existing identity/role-keyed ToolboxSessionProvider, success/explicit discard/logout clear; retry UUID giữ. Deep-link service khác phải xác nhận discard, CSAT reload hỏi trước bỏ draft. Selected Dark và mobile focus/back đã retest browser. Ảnh docs/screenshots/service-status-2.0, logs work/itsm2-evidence/b07-*. Harness5008 đã dừng và fixtures dọn (cả lần bị gián đoạn). Không SMTP thật/Google E2E.

B08 TECHNICALLY_ACCEPTED: incident records MAJOR_INCIDENT/PROBLEM, owner/team current membership, candidates with reason/time/category/location/service explicit link; không suy chung nguyên nhân. Source work/location chỉ Admin/current assignee, current source refs được filter cả history. Manual link INCIDENT-only/current handle, record→ticket→actorS locks; public message explicit/confirmed, một alert/người/replay count từ immutable event, reporter hiện hành kiểm lại inbox/dispatch kể cả oldAdmin. Không đổi SLA/lifecycle/assignment. Problem completion verified cause + permanent solution + prevention owner/date/status/evidence. Unit2/SQL11, frontend8 + affectedB0710/build PASS; independent security PASS, independent actual Edge/MySQL lifecycle/role/privacy/gates/draft/history và UI retest PASS. Team reference độc lập routing flag qua /it-reference/units, Dark/mobile fixes retested top80px/nooverflow390. Root screenshot/SQL verified. Due-date native input chưa claim, validator/SQL có evidence. Harness5009 fixtures/chats đã dọn.

B09 TECHNICALLY_ACCEPTED: migration023, assetService/Repository/Routes/Validator, frontend features/assets. UI /devices (tránh static dist/assets), API /assets. Personal owner-only kể cả Admin; Org Admin explicit custody/current-team maintenance/assigned-user public history; immutable ticket snapshots opt-in specs/serial default-off. Version+UUID retry qua SPA giữ đúng action/payload, không đổi ASSIGN thành RECLAIM sau lost-ack. Same-selection mobile focus80.34px và shared theme tokens đã sửa/retest. Unit3, SQL10 + grouped assets/incidents21, affected backend7, frontend30, build PASS. Root live production artifact+actual SQL ba role đủ create/edit/snapshot RAM8→source16 vẫn8/assign/maintenance privacy/reclaim/source404/retained ticket snapshot; Light/Dark/responsive. Independent security/source/image review PASS, không claim child live UX. Ảnh docs/screenshots/assets-2.0/*-fixed.png; logs work/itsm2-evidence/b09-*. Harness5011/tagc6e29e28 đã dừng/dọn. Applied023 không sửa, dùng forward024 nếu cần.

B11 TECHNICALLY_ACCEPTED: source context cho KB/published runbooks/status/catalog/diagnostics/ticket-work/related Incident/shared Asset snapshots, actual Admin metrics. Server requires use_ai===true, mặc định local facts/rules; no personal inventory/serial/device identity/location in provider projection, role+source auth trước cache và sau provider, reject role change trong triage, cap2global/1actor. Typed opt-in, source links exact saved diagnostic/current ticket, relevantKB filter, facts vs next steps, UTC cohorts/denominators, no privileged writes. Unit19/SQL29/frontend7/build PASS; root actual SQL/browser ba role, key blankfallback, Light/Dark/mobile375≤390/console clean, independent security5 findings closed/image UX PASS (không independent live). Ảnh docs/screenshots/copilot-2.0/*-fixed.png. Harness5012 fixtures9880a5d2/fc609832/d60ddad5 đã dừng/dọn. No migration, real Gemini availability riêng.

B13 TECHNICALLY_ACCEPTED(local profile): backend132/frontend114/fullSQL135PASS4conditionalSKIP(139tests)/build PASS sau sửa. Baseline5/10/20/50 API-only3818req/0errors/429; optimized populated50+real scoped SLA worker2246req/0errors/429, P95read8.01/write14.02ms, route-role max18.92/31.11ms (n≥5, small sample); RSS192.1MiB. Pool4, Windows12logicalCPUs/16GB, không Azure/soak proof. Request-local routing batch giữ nguyên permissions, SQLbudget71→13; migration024 updated_at/id EXPLAIN Admin/Agent backwardindexscan30estrows thay ALL/filesort3079; End reporter75rows/filesort retained. Critical source old/new comparisons + revoke/unavailable/current-write locks PASS; independent security/performance review PASS.

B13 production-artifact browser9routes: desktop single cold LCP88–292ms/API2–7,5preview guards, noThree before opt-in/charts chỉdashboard; focused externalfonts/network blocked. Entry595.20/160.12kB build warning còn; gzip là artifact estimate, wrapper uncompressed. Forced real test readquota4000:429 preserves account/no login,1Assetsrequest/12s/mobile nooverflow. Normal rate observed projection390reads70writes/15m <production2400/180; không actual15m soak. Worker49ticks120alerts include startup/warmup, không fanoutstress. Service-statusEXPLAIN là countplan. Evidence work/itsm2-evidence/b13-{load,focused-load,focused-browser-metrics,rate-browser}.json và b13-*-full.log; screenshots integration-focused-2.0.

Tất cả harness5012/5013/5014 đã dừng/dọn; independent read-only cleanup19baseline/23focused checks0. Quota tag22dacb07 đã dọn. Đo lại chỉ scope bị ảnh hưởng khi batch sau thay đổi; không lặp load toàn bộ nếu không có lý do. Production/realGoogle/Gemini/SMTP/hardware và Azure VM performance vẫn gate riêng.

B10 TECHNICALLY_ACCEPTED (06/12): migration025 backup/apply đúng dev/test và isolated13307. Unit3; grouped SQL26/26; full MySQL153 total/149 PASS/4 conditional SKIP; production-build+Express+MySQL synthetic browser12 critical flows PASS. Independent source/UX review: overlap/foreign-key, ACK sau route đổi, và reschedule target xa bị giữ trong session draft đã sửa/retest. RC transactions + sorted point principal mutexes, plain overlap reads, current actor/RBAC, ticket source privacy, explicit confirmation, manual completion; B07 maintenance reuse. Không SMTP/OAuth thật.

Service Analytics gap đã được lấp trong Dashboard/CSV/Admin Copilot cho đủ tám chỉ số Master; formulas/UTC cohorts/samples/limitations công khai. API hợp nhất giảm dashboard từ 5 báo cáo HTTP request xuống 1; real browser snapshot: 3 requests tổng gồm auth/notifications/report, 10 report GET P95 28.50ms, cold LCP252ms. Read-only MySQL EXPLAIN14 SELECT sau migration026; reopened/backlog/CSAT queries dùng index phù hợp. Direct service sample P95 20.68ms. Dataset nhỏ, smoke measurement, không tải lớn.

Backend `npm test`136/136 PASS; full frontend29files/125 PASS; Dashboard targeted2/2; full isolated MySQL153 total/149 PASS/4 conditional SKIP; B10 browser12 PASS. `npm run build` PASS với warning chunk-size hiện hữu (main597KB, chart411KB, Three.js753KB chỉ tải khi opt-in). Migration026 đã backup/apply dev/test và isolated test, protected-table fingerprints unchanged. B12 P3 đang DEFERRED; sau B14, bước kế tiếp là đánh giá tính khả thi của prototype theo PROJECT_SPEC §9, chỉ làm nếu đủ thời gian kiểm thử Windows và không giảm chất lượng web.

B14 TECHNICALLY_ACCEPTED localhost 06/12: `npm.cmd run test:browser:production` 13/13 PASS trên production build (E2E fixtures), API `/ready` 200 READY và Vite5173 200. Bao phủ guard, loading/error/retry, role queues, global search/debounce, pagination/filters, dashboard report retry, SLA và 5 viewport Kanban. Các luồng SQL/role thực đã kiểm trong acceptance riêng theo batch; browser fixture không thay chúng. Test fixture stale được cập nhật theo routes `/tickets`, `/tickets/filter-options`, `/analytics/report`. Local app đang phục vụ; không production changes.

B12 P3 vẫn DEFERRED. Chỉ mở batch riêng khi có phạm vi user-run rõ, consent cho loại dữ liệu Windows được thu, schema JSON allowlist và kiểm thử preview/import; không background, remote control hoặc thực thi command do AI/user cung cấp.

## Local và dữ liệu

Root D:\Smart IT Helpdesk; main/HEAD f807426, nhiều local diff sẵn có được bảo toàn. Không reset/stash/revert/clean/commit/push; Diagrams/Wireframe read-only. Owner đã yêu cầu deploy code, nhưng lần preflight 06/12 chưa đổi production. SSH timeout; browser portal và Azure CLI chưa khả dụng. Production DB/migration vẫn cần xác minh danh tính và exact pending set trước khi ghi.

Dev/test3306 `smart_it_helpdesk_new_dev/test` đã chạy tới migration026. Runtime/migration accounts theo targetPolicy; trước ghi xác minh host/DATABASE()/CURRENT_USER(). Backup024 private ignored `work/itsm2-backups/2026-12-05T12-24-11-210Z/`; backup026 `work/itsm2-backups/2026-12-05T23-57-58-853Z/`, protected original table fingerprints unchanged. Applied021–026 không sửa/rollback; isolated test cũng đã migrate026. Không seed/reset/truncate/drop DB.

API5000/Vite5173 đã được xác nhận06/12 bằng HTTP200 (`/api/v1/ready` trả READY; `/` có root mount); record work/itsm2-local-processes.json, PID có thể đổi. work/startItsmLocal.ps1 chỉ khi cả2port trống, hidden; work/restartItsmLocalApi.ps1 xác minh đúng process/root/creation time, không kill process lạ. API kèm supervised SLA worker; không email worker. http://localhost:5173. /guides,/diagnostics,/catalog,/service-status mọi role; /technical-tools,/runbooks staff. Preview chỉ xem UI, không là auth/SQL acceptance.

## Production release preflight — 06/12

Owner authorized code deployment, but no release was staged or activated. SSH to `20.24.217.81:22` timed out; this chat has no browser access to Azure Portal and no Azure CLI/PowerShell modules. Normal updater cannot run against the 262-path dirty local tree. Candidate package scripts now include root `shared/` (backend runtime import); `bash -n` passes. No Linux build/runtime package was produced because WSL is not installed. Runbook documents production at 14 migrations; local canonical source has 015–026, but the live pending list is unknown. On resume: restore a secure Azure deployment channel, read current symlinks/readiness/database identity and migration names, build/stage the Linux-compatible candidate, then activate only the owner-approved exact pending migration set. No production changes were made in this preflight.

## Kiểm thử và bước tiếp theo

npm test; npm run test:frontend -- --maxWorkers=1; npm run build. Targeted trong batch, regression tại tích hợp. Loopback EACCES thì chạy đúng lệnh có quyền local, giữ guards. work/runItsmIntegration.mjs [optional safe test paths] chỉ isolated13307/datadir work/production-improvements/mysql-*, runtime sih_new_test, blank provider/OAuth/SMTP, safe fixtures cleanup. Không print env/cookie/secrets; không ép CI flags để đổi4conditionalSKIP thànhPASS. Full log work/itsm2-evidence/mysql-integration.log có thể bị lượt targeted sau ghi đè, giữ summary từng batch riêng.

Thiết bị thật, Google OAuth thật, Gemini availability mới, SMTP delivery thật: PENDING_EXTERNAL_VERIFICATION; không chặn batch độc lập. AI fallback/core deterministic phải dùng được. Không claim production performance.

Giữ các invariants đã nghiệm thu: account approval/three roles/email privacy; routing membership/reassignment current actor; ticket work/runbook private scope + resolve/reopen gates + override audit; deterministic 7 diagnostic groups/manual actions/notes/final outcome, immutable private reports và opt-in original attachment; catalog approval chặn mọi đường fulfillment, SLA snapshot/idempotence; MTTR/category chỉ INCIDENT và UTC cohort rõ; SLA active-only/dispatch authorization. Chi tiết lịch sử trong IMPLEMENTATION_STATUS và source tests, không lặp audit.
 
## Latest release checkpoint — 06/12/2026
 
Owner requested completion/release of the accepted codebase. Fresh checks passed: backend 136/136, frontend 29 files/125, production browser 13/13, and production build (768 MB heap). The 384 MB local cap OOMed; larger local cap succeeded. Existing bundle-size warnings remain documented. B12 stays optional P3/deferred, outside the accepted web release scope.
 
Production is unchanged. Port 22 to the documented VM is unreachable, local browser access to Azure Portal is unavailable in this chat, Azure CLI/PowerShell modules and WSL are absent, and GitHub has CI only. The normal updater rejects the 262-path dirty checkout. No commit/push was made. Local schema includes migrations 015–026 while runbook's last production record is 14; do not infer the live pending set or apply migrations until verified through a secure deployment channel.
 
Resume by restoring approved Azure access, verifying the live release/schema identity and exact pending migrations, packaging the tested source as a Linux-compatible candidate (include root shared/), then staging, activating only the reviewed migration set, and running the runbook smoke checks. Do not claim release until the live site reports the candidate and smoke checks pass.
 
## Production preflight passed; release awaits approval — 06/12/2026
 
SSH from Codex now authenticates to the verified VM. Current backend/frontend release is f8074266128f-improvements-20261202T203311Z; systemd services are active; health is UP; internal/public readiness are READY. No production files, database, active release, or service state were changed.
 
The live schema has 001–014 applied. The exact pending local canonical migrations are 015–026; see the full ordered list and production identity in IMPLEMENTATION_STATUS.md. VM has 490 MiB RAM available, 375 MiB of 2 GiB swap used, and 11.1% root disk usage. Backup unit last Result=success; latest directory is 20261205T193200Z. Activation must run and verify a fresh backup first.
 
Candidate: f8074266128f-improvements-20261206T124957Z; source-plus-dist manifest SHA-256 5b065f51a212a096b7045c9f5e4f9284836f1ab0808e9882d770fce8d70770cc. Production build passed with explicit NODE_ENV=production. Lockfile and production dependencies are unchanged; reuse Linux runtime dependencies rather than Windows node_modules. reviewed-candidate.sh includes shared/ and supports stage without switching active release.
 
Next action requires explicit owner approval for this exact pending migration set and release activation. Until then, do not upload/stage, migrate, switch symlinks, restart, or push. After approval, take and verify a fresh backup; stage candidate; activate through the reviewed script with its exact expected-pending list; verify health/readiness and production smoke checks. Roll back code symlinks only if needed; never run migration down or restore SQL automatically.
 
Runtime DB identity now verified read-only as smart_it_helpdesk_prod / sih_prod_app@127.0.0.1 using the project's targetPolicy check. Migration-specific identity remains enforced by targetPolicy when the approved migration command is run.

## Checkpoint hiện hành 07/12/2026 — cổng activation

Candidate cũ thiếu manifest đã được thay bằng `9dd1ebc24c47-improvements-20261206T182636Z`. Candidate cuối đã stage, khớp 260 tệp và 172 production dependencies Linux. Source là GitHub RC `9dd1ebc24c47` cộng hai sửa đổi vận hành trong `knexfile.js` và `deploy/azure/reviewed-candidate.sh`. Xem [checkpoint](IMPLEMENTATION_STATUS.md) để lấy hash, phạm vi test và exact migrations 015–026. Candidate `20261206T181744Z` đã bị thay thế.

Restore/migrate/recovery đã diễn tập trên MySQL 8.0.46 local từ backup production đã phê duyệt. Candidate đã được kiểm identity production `sih_prod_migrate@127.0.0.1`, `lock_wait_timeout=10`; DB live còn 014. **READY_FOR_ACTIVATION** chờ chủ dự án xác nhận đúng candidate và migrations. Tiếp theo thực hiện [runbook](AZURE_PRODUCTION_RUNBOOK.md), rồi smoke HTTPS và hành trình ba vai trò. Demo localhost nằm trong [README](../README.md); B12 ngoài phạm vi web.

## Checkpoint mới nhất 07/12/2026 — PRODUCTION_RELEASED

Chủ dự án đã duyệt và activation hoàn tất lúc 01:36 ICT. `https://sihdesk.tech` phục vụ candidate `9dd1ebc24c47-improvements-20261206T182636Z`; 026 đã áp dụng, backup trước nâng `/var/backups/sihdesk/20261206T183557Z` đã qua checksum và kiểm cấu trúc. Xem [bằng chứng production](IMPLEMENTATION_STATUS.md) và [runbook](AZURE_PRODUCTION_RUNBOOK.md). Bước tiếp theo là xác minh các luồng nghiệp vụ có đăng nhập bằng tài khoản thật cho ba vai trò. Demo localhost đã có hướng dẫn tái tạo và mẫu SLA ở [README](../README.md).

## Tiếp nối sau sửa lỗi phân nhóm — 07/12/2026

Candidate `9dd1ebc24c47-improvements-20261206T185433Z` đã kích hoạt trên `sihdesk.tech` lúc 01:57 ICT theo yêu cầu phát hành của chủ dự án. Đã xác minh bundle phân tuyến qua HTTPS, health/readiness và schema vẫn ở 026. Xem [checkpoint](IMPLEMENTATION_STATUS.md) và `work/routing-offline-fix/candidate.json`. Tiếp theo Admin có thể tải lại trang phân tuyến và lưu nhóm từ một phiên thật. Sau đó tiếp tục nghiệm thu ticket xuyên ba vai trò khi người dùng yêu cầu.

## Checkpoint production hiện hành — 07/12/2026 02:09 ICT

Hotfix `9dd1ebc24c47-improvements-20261206T190754Z` đang phục vụ. Sửa HTML bị cache nhầm khi đổi release, giữ chunk của hai release trước, có UI tải lại nếu render lỗi và tách quota kiểm tra phiên. `work/web-recovery-hotfix/candidate.json` và [checkpoint](IMPLEMENTATION_STATUS.md) có checksum và kết quả. Backup trước hotfix `/var/backups/sihdesk/20261206T190907Z`; schema vẫn 026. Nếu tab đã trắng trước khi sửa, tải lại Kanban một lần. Tiếp tục nghiệm thu nghiệp vụ có đăng nhập theo vai trò khi chủ dự án sẵn sàng.

## Luồng tự hỗ trợ và chat — localhost, 07/12/2026

Vào `/tickets/new` bằng END_USER để xem gợi ý và chọn tự xử lý xong hoặc **Vẫn cần IT**. Vào hồ sơ bằng IT_AGENT đã nhận ticket và chọn **Nhắn người gửi**. Người báo mở **Nhắn kỹ thuật viên** trong hồ sơ của mình. Chạy `npm.cmd run test:browser:routing -- --headed --grep 'Self-help waits'` để xem lượt kiểm thử Edge bằng API fixture trên `127.0.0.1:5188`. Build local ở `work/support-journey/dist`. Xem [kết quả kiểm thử](IMPLEMENTATION_STATUS.md). Không có migration. Luồng mới chờ phê duyệt phát hành và nghiệm thu có phiên thật; checkpoint production phía trên chỉ ghi kết quả của hotfix trước.

## Demo bảo vệ — 07/12/2026

Phạm vi hiện hành là năm chức năng cốt lõi. Mở ba hồ sơ trình duyệt riêng cho [User](http://127.0.0.1:5009/__acceptance/END_USER), [Agent](http://127.0.0.1:5009/__acceptance/IT_AGENT) và [Admin](http://127.0.0.1:5009/__acceptance/ADMIN). Bản demo dùng MySQL test cô lập và mở với `$env:SIHDESK_SHOW_DEMO='1'` rồi `node work/defense-core/golden-edge.mjs`. Lệnh in từ khóa ưu tiên và mã ticket SLA của lượt demo. Gõ `stop` vào phiên demo để dọn đúng fixture của lượt đó.

1. User dùng từ khóa `labdefense…` ở đầu ra của harness trong tiêu đề, chọn ảnh hưởng Cá nhân, xem gợi ý rồi gửi. Giữ lại mã ticket.
2. Agent mở **Công việc**, mở cùng mã để chỉ ra từ khóa P1 và hai hạn SLA. Xác nhận tiếp nhận, bắt đầu xử lý, xem hỗ trợ phản hồi, ghi kết quả quan sát trong kịch bản demo và ghi nhận đã xử lý.
3. Admin theo dõi cùng mã trên **Kanban**. Mở **Báo cáo**, chọn **Mở ticket đang quá hạn** và tìm `DEMO-SLA-…` để chỉ ra quá hạn phản hồi độc lập. Quay lại **Báo cáo** để đọc MTTR, mẫu số và tỷ lệ theo loại rồi mở phân tích. Gemini từng timeout trong smoke nên demo có phương án dùng hướng dẫn dự phòng.

**Production hiện hành** là `9dd1ebc24c47-improvements-20261206T194831Z`. Activation lúc 02:52 ICT, backup `/var/backups/sihdesk/20261206T195216Z` đã qua checksum; 26 migration đã áp dụng, pending rỗng. Smoke HTTPS/readiness/asset và Google redirect đạt. Release trước `9dd1ebc24c47-improvements-20261206T190754Z` là đích rollback code. Bằng chứng ở `work/defense-core/` và [checkpoint](IMPLEMENTATION_STATUS.md). Kiểm thử đăng nhập thật trên production vẫn cần thực hiện bằng ba tài khoản được phép. Dùng localhost cho demo tạo/sửa ticket và ca SLA có dữ liệu thử nghiệm.

## Gợi ý tự hiện trong form — localhost, 07/12/2026

Vào `/tickets/new` bằng END_USER. Điền tiêu đề và mô tả để thấy gợi ý ngay trong form. Có thể gửi thẳng, kết thúc nếu đã tự xử lý được, hoặc chủ động đồng ý cho Gemini phân tích tiêu đề hiện tại. Chạy `npm.cmd run test:browser:routing -- --headed --grep 'Self-help appears'` để xem lượt Edge local ở `127.0.0.1:5188`. Bản build mới ở `work/inline-ticket-help/dist`. Bản production và bản demo 5009 ở trên vẫn dùng release đã phát hành.

## Xem Dashboard Admin mới — localhost, 07/12/2026

Mở /dashboard bằng phiên Admin trên môi trường dev hoặc chạy node work/report-polish/check.mjs để xem kiểm tra Edge với build local và API fixture. Ảnh trước/sau, chế độ tối, kết quả và candidate.json nằm trong work/report-polish/. Khoảng tùy chỉnh áp dụng bằng nút Áp dụng. So sánh số ticket vi phạm trong kỳ với danh sách đang quá hạn đúng phạm vi. Candidate 9dd1ebc24c47-improvements-20261207T001506Z sẵn sàng cho bước duyệt release, gồm cả gợi ý inline đã nghiệm thu trước đó. Xem checksum ở IMPLEMENTATION_STATUS.md. Production chưa đổi trong batch này.

## Release đã duyệt, chờ kết nối SSH — 07/12/2026

Owner duyệt staging và kích hoạt đúng candidate 9dd1ebc24c47-improvements-20261207T001506Z. Đã đối chiếu SHA-256 archive/manifest local. DNS trỏ đúng VM, HTTPS readiness trả 200 READY. Hai lượt SSH timeout trước xác thực, chưa upload/stage, tạo backup hoặc đổi release. Chưa kiểm thử hai vai trò trên production. Tiếp tục từ work/report-polish/stage.py khi TCP/22 thông, kiểm 26 applied/0 pending, dùng reviewed-candidate.sh để xác minh backup mới trước chuyển bản rồi kiểm HTTPS và phiên Admin/END_USER thật.

## Release Dashboard đã staging, chờ kênh kích hoạt — 07/12/2026

Đã stage candidate 9dd1ebc24c47-improvements-20261207T001506Z trên sihdesk-vm. Xác minh SHA-256 archive/manifest, đủ 263 tệp sau staging, 172 dependency Linux, 26 migration đã áp dụng, 0 chờ, lock 0. SSH kết nối được gián đoạn và các lần gọi activation đều timeout trước khi lệnh chạy. HTTPS /dashboard vẫn khớp manifest release 194831Z, readiness READY. Chưa có backup mới cho lần activation này. Chạy work/report-polish/activate.py khi SSH thông hoặc dùng work/report-polish/azure-run-command.sh qua Azure Run Command trên đúng VM. Chỉ chọn một kênh. Cả hai cách dùng quy trình reviewed-candidate.sh và dừng trước đổi symlink nếu backup hoặc migration không đạt. Sau đó dùng verify-live.py và xác minh hai phiên thật trên Edge.

## Production hiện hành — 07/12/2026 07:43 ICT

Candidate 9dd1ebc24c47-improvements-20261207T001506Z đã kích hoạt và vượt qua smoke production. Backup đã xác minh tại /var/backups/sihdesk/20261207T004341Z. Backend, frontend và hash HTTPS khớp, 26 migration và 0 pending. Gợi ý inline đã xác minh qua phiên END_USER thật trên Edge. Bước còn lại: chủ dự án đăng nhập Admin và mở /dashboard để kiểm tra KPI, biểu đồ và nhận định tự động. Chi tiết trong IMPLEMENTATION_STATUS.md.

Dashboard cũng đã PASS bằng phiên ADMIN thật trên Edge. Kiểm tra KPI, biểu đồ, nhận định và đổi kỳ 7/30 ngày đã hoàn tất. Hai phiên production được nghiệm thu trong phạm vi yêu cầu.


## Tổng quan điều hành và demo dự phòng · 07/12/2026

Demo dự phòng trên máy này: mở Start-Helpdesk-Demo.cmd nếu máy chủ đã dừng, sau đó dùng các link role cổng 5009 trong README. Candidate ở work/ops-release/candidate.json; check-local.mjs đối chiếu dữ liệu demo MySQL, 3 role và SHA-256. Bộ artifact và trình khởi động cục bộ phải ở nguyên workspace. Bản dự phòng độc lập với Internet và dùng dữ liệu demo riêng. Đường chuyển Azure khi SSH timeout là work/ops-release/azure-ops-release.sh: tái tạo frontend từ release trước, kiểm toàn bộ manifest trước stage, backup mới + 0 migration trước kích hoạt.

## Bản mã dùng cho báo cáo · 09/12/2026

Dùng [commit 92bd0e3](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/commit/92bd0e3f4ff6a507cdc36322d7346e2d12e7a7bf) trên `codex/reviewed-helpdesk-2026-12-09` và trích kết quả lượt rà soát trong [Implementation Status](IMPLEMENTATION_STATUS.md). Mở localhost bằng `npm run dev:server` và `npm run dev:client` rồi truy cập `http://localhost:5173` với cấu hình dev đã xác minh. Nếu tích hợp nhánh này, chạy GitHub CI cho PR để kiểm Routing HTTP/MySQL trước khi merge.


## Kết thúc dự án — 17/12/2026

Chủ dự án xác nhận đã hoàn thành và bảo vệ đồ án, yêu cầu lưu bản code cuối lên GitHub và hủy deploy. Đối chiếu 357 tệp runtime, shared, kiểm thử và CI của workspace với main trên GitHub tại 92bd0e3: nội dung khớp. Commit kết thúc kế thừa mốc này và lưu README, checkpoint cùng các script vận hành đã dùng. Ảnh, tài liệu cá nhân, output và môi trường demo trong work/ được giữ cục bộ.

Production đã dừng qua Azure Portal trên đúng sihdesk-vm. Trước khi dừng VM, xác minh database smart_it_helpdesk_prod, ghi nhận active release 9dd1ebc24c47-improvements-20261207T001506Z, dừng ứng dụng, Nginx và monitor, tạo backup cuối tại /var/backups/sihdesk/20261216T200101Z. Cả database.sql.gz và private-state.tar.gz đạt SHA-256, gzip SQL và cấu trúc tar đạt. Backup hoàn tất lúc 03:01:01 ngày 17/12/2026 giờ Bangkok. Backup này nằm trên ổ đĩa VM, chưa có xác nhận tải bản mới xuống máy.

Azure Portal xác nhận Stopped (deallocated). Dữ liệu, managed disk, public IP và cấu hình domain còn được lưu giữ. Storage/networking có thể tiếp tục phát sinh phí. Trước khi xóa tài nguyên vĩnh viễn, cần quyết định rõ phạm vi và nơi lưu bản backup độc lập.

Kiểm tra kết thúc: Vite production build PASS trên source hiện tại, còn cảnh báo chunk Three.js đã có. JavaScript/Python và hai script Bash vận hành đã kiểm tra cú pháp. Bản Git cục bộ trước commit cuối được lưu trong work/project-closure-2026-12-17/repository-before-final.bundle. Các con số test ngày 09/12 ở trên là bằng chứng lịch sử, không phải lượt test mới ngày đóng dự án.
