# Acceptance criteria 2.0

Requirements/roadmap: PROJECT_SPEC. Status/evidence hiện hành: IMPLEMENTATION_STATUS/HANDOFF.

| Status | Ý nghĩa |
|---|---|
| NOT_STARTED | Chưa triển khai batch 2.0; nền cũ có liên quan chưa có nghĩa module xong |
| IN_PROGRESS | Đang code/verify, còn bước bắt buộc |
| IMPLEMENTED | Luồng đã code đủ, chưa đủ tests |
| TESTED | Tests liên quan đạt, ghi phạm vi/skips |
| TECHNICALLY_ACCEPTED | Đạt DoD và critical flows/permissions/migration/UI/regression có evidence, không còn lỗi nghiêm trọng; Codex nghiệm thu kỹ thuật và tự tiếp batch phụ thuộc |
| PENDING_EXTERNAL_VERIFICATION | Kiểm thiết bị thật/Google OAuth thật/provider hoặc quyền ngoài chưa thực hiện được, ghi rõ phạm vi và không suy PASS |
| BLOCKED | Phần phụ thuộc chưa làm tiếp được; nêu nguyên nhân/hành động, làm việc độc lập |
| DEFERRED | Để sau theo priority/điều kiện, không là hoàn thành |

## Definition of Done

Chức năng thật xuyên suốt, đáp ứng PROJECT_SPEC, tiếng Việt/UI consistent; đúng role/resource authorization server khi có API; validation/size/time caps; loading/empty/error/unsupported; responsive/Light/Dark/keyboard; không request dư; targeted tests và critical flows; refresh/read-back khi persist; regression thích hợp; migration local an toàn; không lỗi nghiêm trọng chưa xử lý, không phá tính năng cũ/fake data; localhost trực tiếp thử được. UI/API skeleton chưa đạt. Chính sách owner 03/12/2026 thay READY_FOR_REVIEW bằng technical acceptance: tự thực hiện loop code→test→browser→review→fix/retest→accept→checkpoint→next, không cần duyệt từng batch. Product acceptance và production release là gate riêng. Independent review khi phù hợp/đủ nguồn lực; nếu không ghi self-review. Chỉ xin owner can thiệp cho quyết định nghiệp vụ lớn chưa xác định, quyền bắt buộc, data risk, chi phí hoặc production.

## B00–B02

- B00: DB identity/schema khớp source, localhost ready; session tập trung/dedup, Retry-After/backoff không logout vì 429, login quota tách session reads; route lazy/tokens/theme. Nền đúng sẵn không làm lại.
- B01: đủ 12 công cụ PROJECT_SPEC §6. HTTP allowlist/latency thực, không ICMP/monitoring hạ tầng; system info browser giới hạn rõ; keyboard/media/speaker/screen hoạt động thật; compatibility/unsupported; SHA-256 và password local không lưu raw; report chọn dữ liệu/xem trước trước share.
- B02: đủ 10 công cụ; IPv4/CIDR /0,/31,/32 và invalid cases; bounded log/JSON/regex/diff worker + timeout, không execute input; checksum; timestamp timezone rõ; report; lookup có nguồn/không bịa. Staff-only navigation, API giữ server RBAC.
- Media user-initiated, cleanup cả lỗi/late grant/switch/unmount, permission-denied/unsupported được kiểm. Không upload raw media/file/password. User-confirmed khác measured; stream mở được không chứng minh thiết bị tốt.
- Report opt-in từng kết quả, source/time, tách giả thuyết/chưa đo, preview/edit/delete/export; không tự gửi, persistence phải xác nhận và kiểm scope.

## Batch sau

B03 DB KB draft/review/publish/archive/version + feedback scope/unique. B04 decision tree, evidence types/outcomes và unresolved→ticket, không chặn tạo ticket. B05 catalog dùng chung ticket, INCIDENT/SERVICE_REQUEST và configurable form/team/approval/SLA. B06 workspace/runbook version snapshots/public-private/verification. B07 real/managed service status UNKNOWN và subscription, CSAT linked/unique/scope. P2 sau P1 ổn định. B11 context role/source/fallback/provider failure. B12 user-run Windows chỉ sau web core, preview/consent, không background/control/AI commands.

B13 integration/security/performance và B14 technical localhost acceptance cần bằng chứng riêng; Product Owner acceptance/release là gate riêng; unit/mock session không thay Google E2E, local không thay production. Không thay production trong phiên này.

Critical gates cho B03–B06: published snapshot giữ nguyên khi sửa draft; current DB actor/RBAC trước dùng nguồn ticket; private report chia sẻ có opt-in; UUID retry qua lost response/navigation không tạo trùng; Catalog approval chặn cả collaboration và routing, giữ lock order trước user allocation; Runbook snapshot/private history bảo toàn, required PASS có evidence, incomplete chặn resolve, reopen cần kiểm chứng mới. Core vẫn dùng được khi Gemini không khả dụng.
