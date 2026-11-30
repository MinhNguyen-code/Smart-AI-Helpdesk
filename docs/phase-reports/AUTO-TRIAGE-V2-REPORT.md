# Auto-Triage v2 — báo cáo checkpoint 19/11/2026

**Kết luận Phase A: PARTIAL. Phase B: DESIGN ONLY / NOT VERIFIED.** Source audit và tài liệu thiết kế đã hoàn tất; engine v2, test v2 và branch tính năng chưa được triển khai. Không commit, push, merge, chạy migration, seed hay integration test ghi SQL.

## 1. Phạm vi và phụ thuộc

- Đã đọc `AGENTS.md`, toàn bộ `Codex.md`, `docs/PROJECT_SPEC.md`, `docs/API_SPEC.md`, `docs/DATABASE_DESIGN.md`, tài liệu workflow hiện có, `ticketPolicy.js`, `ticketRoutes.js`, `ruleRoutes.js`, unit tests và migration uniqueness.
- Đã kiểm kê `Diagrams/` (5 file) và `Wireframe/` (đủ 7 ảnh gốc); không sửa bất kỳ file tham chiếu nào. `PROJECT_SPEC.md` giải quyết mâu thuẫn `Codex.md` còn mô tả hai mức URGENT/NORMAL: quyết định đã phê duyệt là P1–P4; source hiện dùng P1–P4 và giữ giá trị legacy.
- `server/src/app.js:9-10,81-82` hiện gắn ticket/router và rule/router hiện hữu. `server/src/modules/ticketWorkflow/` cùng workflow docs là thay đổi **untracked**, chưa gắn vào Express; không coi proposal này là behavior production.
- Git HEAD local: `829e762` trên `fix/security-ci-hardening`; `origin/main` ở `396ffa7`, local `main` cũ hơn. GitHub PR #2 (`fix/security-ci-hardening`→`main`) còn **open, merged=false** tại thời điểm kiểm tra. Working tree có nhiều sửa đổi/untracked thuộc UI/workflow/worker; được giữ nguyên. Không tạo hoặc chuyển branch khi tree này chưa được bảo toàn và PR dependency chưa được duyệt/tích hợp.

## 2. Phân tích source hiện hành

| Hành vi | Bằng chứng | Kết quả/rủi ro |
|---|---|---|
| NFD, bỏ dấu, `đ→d`, viết thường, gom dấu câu | `server/src/modules/ticketPolicy.js:3-6` | NFC/NFD và không dấu đã hoạt động ở ca đơn giản |
| Khớp cụm có ranh giới, tách title/description, bỏ inactive | `ticketPolicy.js:8-15` | Không khớp substring `server sậpabc`; chưa alias/fuzzy/ngữ nghĩa phủ định |
| P1→P4, organization override P1, fallback P3 | `ticketPolicy.js:16-23` | Phủ định `không bị mất mạng` vẫn P1; fuzzy P1 chưa có chính sách an toàn |
| Evidence v1 | `ticketPolicy.js:21` | Chỉ `version/impact/matches`; thiếu nguồn, method, chất lượng, review, giải thích có cấu trúc |
| Tạo ticket cùng snapshot SLA/history/notification | `server/src/modules/ticketRoutes.js:65-84` | API phụ thuộc `{priority,evidence,reason}`; không đổi contract này |
| Rule CRUD và unique keyword | `server/src/modules/ruleRoutes.js:20-63`, `server/migrations/20261116000004_unique_rule_keyword.js:7-13` | Alias không được thay đổi normalized key; unique migration đã có, không tạo/sửa migration ở checkpoint này |

Baseline thử thuần hàm với 3 rule P1 tổng hợp: `server sập`→P1; `sever sap`→P3; `máy chủ bị sập`→P3; `mất mạng`→P1; `mat mang`→P1; `wifi khong vao duoc`→P3; `không bị mất mạng`→**P1 sai ngữ cảnh**; `server sậpabc`→P3. Đây là kết quả engine v1, không phải test v2.

## 3. Thay đổi thực tế

Chỉ thêm tài liệu chưa stage:

1. `docs/AUTO_TRIAGE_V2_SPEC.md` — chính sách normalization, alias, fuzzy có giới hạn, phủ định, precedence, evidence v2, giới hạn hiệu năng và tương thích snapshot.
2. `docs/AUTO_TRIAGE_TEST_MATRIX.md` — ca dương/âm, thứ tự, inactive, impact, SLA snapshot, determinism và benchmark; tách baseline khỏi mục tiêu chưa kiểm chứng.
3. `docs/AI_FALLBACK_DESIGN.md` — thiết kế MySQL job bền vững, provider adapter, validation, human review, privacy; disabled mặc định.
4. Báo cáo này.

Không sửa runtime source, API, frontend, Rule CRUD, schema, credential hoặc các file đã có sửa đổi chưa commit. Không tạo feature branch do gate PR #2 và working tree.

## 4. Kiểm chứng đã chạy

| Phép kiểm | Lệnh / thao tác | Kết quả |
|---|---|---|
| Git/PR | `git status --short --branch`, `git branch -vv`, `git log -4 --oneline --decorate`; GitHub `get_pr_info #2` | HEAD `829e762`, PR #2 open, nhiều dirty paths; **PASS kiểm kê**, chưa đủ gate code |
| Unit baseline | `npm.cmd run test:unit` | Exit 0; **21 pass, 0 fail**, bao gồm test workflow untracked; không có test v2 |
| Backend unit/API baseline | `npm.cmd test` | Exit 0; **30 pass, 0 fail**. Test `/ready` chấp nhận cả 200 lẫn 503 theo tình trạng DB, nên riêng suite này không chứng minh readiness=200 |
| Frontend baseline | `npm.cmd run test:frontend` | Exit 0; **4 files, 8 tests pass**. Không có giao diện triage v2 |
| Production build baseline | `npm.cmd run build` | Exit 0; build PASS, còn cảnh báo chunk `TicketProgress` 523,78 kB sau minify; không liên quan trực tiếp Phase A |
| Benchmark baseline | `npm.cmd run benchmark:triage` | Exit 0; 10.000 vòng, 4 rule tổng hợp, p50 **0,016 ms**, p95 **0,035 ms**, p99 **0,197 ms**. Chỉ thuần hàm; không HTTP/MySQL/concurrency |
| Benchmark baseline quy mô lớn hơn | Node inline import `classifyPriority()` với 500 rule tổng hợp, mô tả 20.000 ký tự, warm-up 20 + 200 vòng đo mỗi kịch bản | Exit 0; no-match p50/p95/p99 **2,401/2,967/3,084 ms**; match quy tắc cuối **2,367/2,863/3,067 ms**. Vẫn là v1 thuần hàm, chưa đo v2/HTTP/MySQL/concurrency |
| Dev rule inventory | Read-only `SELECT DATABASE(), CURRENT_USER()` + `assertIdentity('development','runtime', ...)`; `SELECT COUNT`, priority grouping, duplicate-group count và `SHOW INDEX` | Lần đầu trong sandbox: `EACCES 127.0.0.1:3306`; chạy lại với quyền truy cập localhost được duyệt: **đúng schema/account dev mới**, 6 rule active, P1=5/P3=1, normalized duplicate groups=0; unique index `uq_priority_rules_normalized_keyword` hiện diện. Không in secret/row cá nhân; không ghi SQL |
| Baseline examples | Node inline import `classifyPriority()` với 3 rule tổng hợp | Exit 0; 8 kết quả ở Mục 2 |
| Kiểm tra tài liệu | `git diff --check`; kiểm tra 4 file mới bằng PowerShell regex trailing whitespace, số code fence và newline cuối file | Exit 0 cho tracked diff (có cảnh báo CRLF ở file dirty khác); 4 file mới không có trailing whitespace, fence cân bằng, có newline cuối file |

**Không chạy:** migration/seed, integration test có fixture SQL, benchmark API ghi ticket, browser Google. Các phép kiểm ở trên là kết quả mới của 19/11/2026; chưa có test/benchmark cho engine v2.

## 5. Trạng thái nghiệm thu

| Hạng mục | Trạng thái | Lý do |
|---|---|---|
| Audit source, repo, 7 wireframe, tài liệu | PASS | Đã đọc/kiểm kê, không sửa reference |
| Baseline unit test và benchmark nhỏ | PASS trong phạm vi đã chạy | 21/21; số đo 4 rule không đại diện quy mô thật |
| Baseline backend/API, frontend, build | PASS trong phạm vi đã chạy | 30/30 backend, 8/8 frontend, build exit 0; chunk warning còn tồn tại |
| MySQL dev rule inventory | PASS chỉ đọc | Đã xác minh identity trước SELECT, không có writes |
| Phase A source/alias/fuzzy/negation/evidence v2 | BLOCKED ở gate triển khai | PR #2 chưa merge/stack approval; working tree có thay đổi khác cần bảo toàn |
| Phase A integration/SLA snapshot/Rule HTTP test | NOT VERIFIED | Không chạy SQL-writing integration khi chưa có quyền riêng |
| Phase B AI | DESIGN ONLY / NOT VERIFIED | Không migration/provider/worker/flag; chờ phê duyệt riêng |

## 6. Gate kế tiếp

Chủ dự án đã trả lời sẽ **tự review và merge PR #2**. Chủ dự án cũng cho phép dùng **stash có tên rồi khôi phục** để bảo toàn working tree chưa commit khi tạo branch Phase A; checkpoint này chưa thực hiện stash vì PR #2 vẫn open. Sau khi PR #2 được merge, kiểm tra lại HEAD/remote và trạng thái file; lưu thay đổi bằng stash có tên (gồm file untracked cần giữ), tạo branch tính năng riêng từ base đã xác nhận rồi khôi phục đúng phần việc tương ứng mà không ghi đè công việc khác. Triển khai `ticketPolicy.js` + alias catalog + unit tests theo đặc tả; giữ API và snapshot, chạy unit/build/benchmark đại diện. Chỉ chạy MySQL integration trên `smart_it_helpdesk_new_test` sau khi có phê duyệt riêng cho fixture ghi/xóa và xác minh `DATABASE()/CURRENT_USER()`; không chạm schema lịch sử. Phase B vẫn chỉ là bản thiết kế cho tới khi có quyết định riêng về dữ liệu và provider.

