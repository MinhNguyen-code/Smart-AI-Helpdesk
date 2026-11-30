# Auto-Triage Engine v2 — đặc tả Phase A

Trạng thái: **đặc tả để review, chưa triển khai** (19/11/2026). Phase A chỉ được viết trên branch tính năng riêng sau khi xử lý PR #2 và working tree hiện tại. Không có thay đổi MySQL trong tài liệu này.

Ghi chú sau baseline: `ticketPolicy.js` trong working tree hiện có **hotfix v1 hẹp** để bỏ khớp từ khóa khi đứng ngay sau `không bị`, `không còn`, `đã hết`, `chưa`. Các số liệu/ca baseline bên dưới là trước hotfix; alias, fuzzy, evidence v2 và các ca ngữ nghĩa phức tạp vẫn chưa triển khai.

## 1. Phạm vi và hợp đồng hiện có

- Ticket mới đi qua `classifyPriority()` trong `server/src/modules/ticketRoutes.js`; bản đề xuất workflow chưa gắn route cũng gọi cùng hàm trong `server/src/modules/ticketWorkflow/ticketCreationService.js`. Không đổi contract `{ priority, evidence, reason }`.
- `priority` vẫn là `P1`–`P4`. `organization` tiếp tục buộc `P1` theo quyết định đã phê duyệt. `URGENT`/`NORMAL` là dữ liệu legacy được ánh xạ `P1`/`P3` khi đọc quy tắc.
- Giữ `normalizePhrase()` tương thích với `priority_rules.normalized_keyword` và unique index `uq_priority_rules_normalized_keyword`. Không tái chuẩn hóa hoặc sửa hàng hiện có. Alias dùng trong *matching*, không dùng làm khóa unique của Rule CRUD.
- `tickets.priority`, `priority_reason`, `priority_evidence` và hai hạn SLA là snapshot lúc tạo. Sửa quy tắc/alias/chính sách sau đó không làm đổi ticket cũ. Nếu cần phân loại lại, phải có quy trình riêng được duyệt và audit.
- `GET/POST/PATCH/DELETE /api/v1/rules`, `POST /api/v1/tickets`, giao diện và mô hình dữ liệu giữ nguyên. Bằng chứng JSON v2 là thay đổi cộng thêm; trường `evidence.matches[*].id/keyword/priority` vẫn có để giữ tương thích với dữ liệu/test hiện hành.

## 2. Baseline đã quan sát

`normalizePhrase()` hiện dùng Unicode NFD, bỏ dấu kết hợp, chuyển `đ` thành `d`, viết thường và gom dấu câu/khoảng trắng. Khớp cụm từ ở ranh giới từ, tách title/description, bỏ quy tắc inactive. Quy tắc mạnh nhất theo P1→P4; không khớp dùng P3. Kết quả hiện thiếu alias, lỗi gõ, ngữ cảnh phủ định, nguồn quyết định, chất lượng khớp và cờ review. Thứ tự `matches` còn phụ thuộc thứ tự hàng MySQL vì truy vấn không có `ORDER BY`.

Với quy tắc mẫu `server sập`/`mất mạng`/`không vào được LMS` đều P1 và impact `individual`, baseline trả: `server sập` P1, `sever sap` P3, `máy chủ bị sập` P3, `mất mạng` P1, `mat mang` P1, `wifi khong vao duoc` P3, `không bị mất mạng` **P1 sai ngữ cảnh**, `server sậpabc` P3.

## 3. Chính sách matching v2

1. Kiểm tra impact và các giới hạn đầu vào hiện có. Chuẩn hóa title và description **riêng biệt** qua dạng NFD; bỏ dấu kết hợp, quy đổi `đ`, viết thường, gom dấu câu và khoảng trắng. NFC/NFD cho cùng token. Không ghép hai trường thành một cụm từ.
2. Đọc toàn bộ quy tắc active, sắp xếp ổn định theo `id` tăng dần, bỏ keyword rỗng/priority không hợp lệ trong matching và đánh dấu cần review nếu phát hiện cấu hình sai. Giữ nguyên bản keyword gốc trong evidence.
3. Khớp chính xác trên ranh giới token/cụm từ trước. Không khớp `server sap` bên trong `server sapabc`.
4. Khớp alias trong danh mục **có phiên bản, được review trong source**. Ví dụ ứng viên: `may chu bi sap`/`may chu sap` → quy tắc `server sap`; `wi fi` → `wifi` chỉ khi có quy tắc tương ứng. Alias phải có quan hệ nghĩa hẹp, không tự coi mọi lỗi Wi-Fi là sự cố `mất mạng` toàn hệ thống. Từ viết tắt như `lms`, `vpn`, `wifi` cần danh mục rõ ràng; không sinh alias suy đoán. Đụng độ alias giữa nhiều quy tắc ưu tiên khác nhau thì không tự quyết định theo alias.
5. Chỉ chạy fuzzy sau exact/alias cho vị trí chưa khớp. So sánh token cùng ngữ cảnh cụm từ, tối đa một token sai mỗi cụm. Token dài 5–7 ký tự cho tối đa 1 edit; từ 8 ký tự trở lên tối đa 2 edit; token dưới 5 ký tự, số, mã lỗi, acronym và từ phủ định không fuzzy. Không fuzzy nguyên câu hoặc cho phép xóa cả từ. Nếu nhiều ứng viên có cùng khoảng cách/chất lượng dẫn tới ưu tiên khác nhau, đánh dấu mơ hồ và trở về mặc định cần review.
6. Với từng occurrence, xét phủ định **ngoài** phạm vi cụm khớp: `khong bi`, `khong con`, `chua`, `da het` trong cửa sổ gần bên trái có thể phủ nhận sự cố. Không coi `khong` nằm **trong** keyword `khong vao duoc lms` là phủ định. Trường hợp ngữ pháp không chắc chắn được đánh dấu `ambiguous`, không tự nâng P1 từ occurrence đó. Cửa sổ và bộ mẫu phải được cố định trong mã và kiểm thử; không dùng mô hình ngôn ngữ ở Phase A.
7. Chọn P1→P4 từ các match exact/alias không bị phủ định. Nếu chỉ có fuzzy P1, giữ P3 và yêu cầu review; P1 chỉ đến từ exact/alias tin cậy hoặc override `organization`. Fuzzy P2–P4 chỉ được áp dụng khi ứng viên duy nhất, không có phủ định và vượt ngưỡng chất lượng đã kiểm thử; còn lại P3. Không có match tin cậy trả lý do mặc định/không chắc chắn tường minh.
8. Giữ ưu tiên `organization` là P1 sau phân tích văn bản. Evidence vẫn ghi match, phủ định và lý do override để người xem không nhầm P1 là do keyword.

### Giới hạn và tính xác định

- `match_quality` là thang heuristic **0..1**, không phải xác suất AI: exact = 1; alias đã duyệt = 0,95; fuzzy tính theo edit distance trong khoảng 0,60..0,89; fallback không có điểm (`null`). Ngưỡng fuzzy áp dụng cần được chốt bằng test âm/dương trước khi viết code.
- Chỉ fuzzy tối đa 500 quy tắc active, 2.048 token mỗi ticket và 50.000 phép so sánh; khi vượt ngân sách, bỏ qua fuzzy, giữ exact/alias, ghi `fuzzy_skipped_budget` và khuyến nghị review. Không âm thầm cắt bỏ exact. Dùng cache/tiền xử lý từ khóa trong phạm vi request hoặc cache có invalidation khi Rule CRUD thay đổi; benchmark cả trường hợp nhiều quy tắc.
- Sắp xếp ứng viên theo method (exact > alias > fuzzy), priority (P1→P4), rule ID và vị trí xuất hiện; không phụ thuộc thứ tự MySQL. Alias/negation config có `alias_catalog_version` để phát lại quyết định lịch sử.

## 4. Evidence v2 trong JSON hiện có

Giữ `priority_reason` là câu ngắn cho UI. `priority_evidence` dự kiến chứa:

```json
{
  "version": 2,
  "engine_version": "rule-based-v2",
  "impact": "individual",
  "final_priority": "P3",
  "source": "fallback_uncertain",
  "match_method": "fallback",
  "match_quality": null,
  "matched_rule_ids": [],
  "matched_keywords": [],
  "matches": [],
  "alias_catalog_version": 1,
  "explanation": "Không có khớp đủ tin cậy; dùng P3 và đề nghị xem xét.",
  "review_recommended": true,
  "flags": ["negated_candidate"]
}
```

`source` thuộc `organization_impact | rule_exact | rule_alias | rule_fuzzy | fallback_no_match | fallback_uncertain`. `matches` lưu rule ID, keyword gốc, alias được dùng (nếu có), method, quality, vị trí trường, trạng thái phủ định và priority quy tắc. Không lưu lại toàn bộ title/description trong evidence. Giới hạn tối đa 32 match chi tiết; nếu vượt, luôn giữ match quyết định, thêm tổng số và `evidence_truncated`, khuyến nghị review. `matched_rule_ids`/`matched_keywords` phản ánh các match được lưu và không chứa dữ liệu vượt quá giới hạn. Không đưa điểm heuristic vào public UI như “độ tin cậy AI”.

## 5. Triển khai và gate

- Ưu tiên thay đổi thuần hàm trong `ticketPolicy.js` và thêm danh mục alias versioned; không sửa migration cũ, Rule CRUD, SLA calculation hoặc transaction tạo ticket nếu không cần thiết. Nếu muốn alias do Admin sửa trực tuyến, phải đề xuất migration mới và được review riêng; **không nằm trong Phase A hiện tại**.
- Thêm unit tests trong `server/tests/unit/ticketPolicy.test.js`; sau khi có quyền ghi SQL test riêng, chạy integration bảo toàn snapshot và HTTP Rule/Ticket. Không dùng test ghi vào dev/historical schema.
- Gate: PR #2 đã được review/tích hợp hoặc chủ dự án chấp thuận rõ một stacked branch trên head PR #2; working tree hiện tại phải được bảo toàn bằng worktree/branch riêng trước khi viết code. Không tự merge, commit, push. Chỉ nhận Phase A khi ma trận test, build và benchmark quy mô đại diện có bằng chứng.

