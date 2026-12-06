# Hybrid AI fallback — thiết kế tùy chọn, không thuộc MVP

> Historical job-queue proposal, scope 2.0 ngày 03/12/2026 đã thay giới hạn “không thuộc MVP”. Source hiện có role-scoped copilot/Gemini/static KB fallback. Không suy mọi job table/queue/gate bên dưới đã được triển khai hoặc cần tạo lại. B11 theo PROJECT_SPEC; current implementation/provider verification tại IMPLEMENTATION_STATUS; policy lâu dài tại Codex.md. Giữ nguyên thiết kế gốc bên dưới làm tham chiếu.

Trạng thái: **DESIGN ONLY / DISABLED** (19/11/2026). Không có feature flag chạy thực tế, migration AI, provider call, worker AI hoặc chia sẻ ticket thật. Mọi bước triển khai và kết nối nhà cung cấp cần phê duyệt riêng.

## 1. Điều kiện và ranh giới

Engine Rule-Based v2 là nguồn phân loại chính. Chỉ xét AI khi evidence trả `source=fallback_no_match` hoặc `fallback_uncertain` (hoặc cờ review theo chính sách đã duyệt), cấu hình AI được bật **tường minh**, ticket thuộc diện được phép và chính sách chia sẻ dữ liệu đã được phê duyệt. `priority === 'P3'` không đủ làm trigger vì P3 có thể là kết quả chính xác hoặc organization impact có thể tạo P1 dù text mơ hồ. Không sửa SLA/priority theo gợi ý AI.

## 2. Luồng bền vững được đề xuất

```text
POST /tickets ── transaction: ticket + rule/SLA snapshot + history + notification
                            + AI-job intent (chỉ khi eligible và flag bật)
             └─ COMMIT ── 201, không đợi provider
                              │
                       MySQL job worker
                              │
                    validated staff suggestion
                              │
                     human review/reject
```

Để không mất job nếu process chết giữa commit ticket và lệnh `INSERT job` riêng, **khuyến nghị ghi AI-job intent trong cùng transaction tạo ticket**; worker chỉ nhìn thấy sau commit. Điều này khác thứ tự mô tả “commit rồi ghi job” theo thời điểm ghi vật lý, nhưng bảo đảm job và ticket cùng tồn tại. Nếu bắt buộc enqueue sau commit, phải có `UNIQUE(ticket_id, engine_version)` cùng reconciler định kỳ tìm ticket eligible chưa có job; API vẫn không chờ LLM. Quyết định transaction/reconciler phải được review trước implementation. Không tái sử dụng `email_outbox` vì ngữ nghĩa, retry và quyền dữ liệu khác nhau.

Migration **mới, có phiên bản và chưa tạo** được đề xuất cho `ai_analysis_jobs`: `id`, `ticket_id`, `engine_version`, `status` (`pending/processing/completed/failed/skipped`), `attempts`, `next_attempt_at`, `lease_token`, `locked_until`, `created_at`, `updated_at`, `last_error_code`, unique `(ticket_id, engine_version)` và index `(status, next_attempt_at)`. Bảng `ai_suggestions` tách dữ liệu hiển thị: `job_id` unique, `ticket_id`, `suggested_priority`, nullable `suggested_category_id`, `suggested_resolution_steps`, `explanation`, `provider`, `model`, `review_status`, `reviewed_by`, `reviewed_at`, timestamps. Không lưu prompt thô mặc định. DDL chỉ nhắm schema project-owned sau khi có approval, kiểm tra dữ liệu trước khi chạy; không sửa migration lịch sử.

Worker claim job bằng transaction/lease có thời hạn và khóa phù hợp MySQL 8; `lease_token` xác thực kết quả từ worker đang giữ lease. Bounded concurrency (mặc định đề xuất 2), tối đa 3 lượt thử, exponential backoff có jitter, timeout provider khoảng 3 giây, giới hạn số job/phút. Worker lỗi hoặc nhà cung cấp không sẵn sàng chỉ đánh dấu/retry job; ticket, SLA, notifications và API tiếp tục hoạt động. Hết retry chuyển `failed`, hiển thị trạng thái cho staff, không quay vòng vô hạn. Recovery sau restart claim lại lease hết hạn; unique key ngăn job trùng nhưng provider call có thể lặp, nên xử lý at-least-once và không có side effect lên ticket.

## 3. Adapter và kiểm tra đầu ra

Interface đề xuất `analyze({ sanitizedTicket, categories, signal }) -> unknown`: adapter Gemini, local inference và mock test đều dùng cùng hợp đồng. Worker cung cấp `AbortSignal` timeout; adapter không tự chạm database và không được cấp session/OAuth tokens. Chỉ mock provider trên dữ liệu tổng hợp trong automated test. Không thêm dependency/provider SDK cho MVP khi chưa được duyệt.

Parse output tối đa 4 KB và validate schema nghiêm ngặt:

```json
{
  "suggested_priority": "P2",
  "suggested_category_id": null,
  "suggested_resolution_steps": ["Kiểm tra kết nối mạng tại thiết bị."],
  "explanation": "Dấu hiệu cần kiểm tra thủ công."
}
```

`suggested_priority` chỉ P1/P2/P3/P4; category phải là ID danh mục đang active hoặc null; steps là mảng tối đa 5 chuỗi ngắn, không chứa markup thực thi; explanation bị giới hạn độ dài. Provider/model do server gắn từ cấu hình adapter, không tin metadata tự khai của model. JSON lạ, field thừa, kiểu sai, category không tồn tại hoặc text quá dài đều bị từ chối. Render text escaped; tuyệt đối không thực thi SQL, shell, URL, code hoặc “hướng dẫn quản trị” từ model. Nội dung ticket là dữ liệu không đáng tin, không phải system instruction.

## 4. Quyền và duyệt thủ công

Chỉ IT_AGENT/ADMIN có quyền xem ticket theo chính sách hiện hành mới được xem suggestion. `END_USER` không thấy prompt, model metadata hay gợi ý nội bộ. Staff có thể đánh dấu **chấp nhận để tham khảo** hoặc từ chối với lý do/audit. Không có nút “áp dụng priority” cho tới khi chính sách đổi priority/category thủ công được duyệt: ai được đổi, thời điểm, xử lý SLA snapshot, thông báo và audit. Bất kỳ thao tác đổi thật nào phải đi qua API nghiệp vụ độc lập với version check/RBAC, không gọi trực tiếp từ worker. Không tự đổi assignee, trạng thái, role hoặc deadline.

## 5. Quyền riêng tư và vận hành

- API key chỉ ở cấu hình server, không ở `VITE_*`, frontend, log hay tài liệu. Không dùng production credential trong test.
- Trước external inference phải có chính sách data sharing, mục đích, lưu giữ/xóa, khu vực xử lý và sự chấp thuận phù hợp. Khi chưa có, flag off cho ticket thật; demo dùng dữ liệu tổng hợp.
- Đầu vào tối thiểu: tiêu đề/mô tả đã lọc email, số điện thoại, token, URL riêng, mã định danh và thông tin cá nhân theo bộ lọc có test; giới hạn ký tự. Không gửi attachment, cookie, header, Google sub, session, tên/email người báo hoặc comment private.
- Log chỉ job ID, ticket ID nội bộ, trạng thái, mã lỗi chung, thời gian và số lượt thử; không log prompt/response thô hay secret. Giới hạn thời gian lưu gợi ý và quyền truy cập cần duyệt.
- Theo dõi queue depth, tuổi job, timeout, retry, failure rate và chi phí/giới hạn provider; có kill switch server-side. Kịch bản provider outage phải giữ Rule-Based, SLA và API ticket bình thường.

## 6. Gate tương lai

Review bảo mật/quyền riêng tư và chính sách dữ liệu; duyệt migration mới trên schema mới; test idempotency/crash/retry/timeout/schema/RBAC; kiểm thử provider bằng ticket tổng hợp; xác định cách duyệt priority thủ công và SLA trước khi làm chức năng “apply”. Chưa có gate nào ở đây là bằng chứng AI đã hoạt động.

