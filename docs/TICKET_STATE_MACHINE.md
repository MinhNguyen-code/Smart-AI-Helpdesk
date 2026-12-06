# Ticket state machine — proposed amendment

> HISTORICAL proposal (03/12/2026). Source hiện có three-state compatibility và five-state feature flag, migration 008 và SLA pause compensation PENDING_USER→IN_PROGRESS trong ticketPolicy/ticketService. Câu SLA tiếp tục chạy và mọi deadline không đổi dưới đây là đề xuất cũ, không phải runtime hiện tại. Không bật flag/xóa compensation chỉ theo proposal. Applied schema/flags: IMPLEMENTATION_STATUS.md; authority: Codex.md và PROJECT_INTELLIGENCE_RECONCILIATION.md. Giữ nguyên bản đề xuất dưới đây để truy vết.

The approved MVP is still `OPEN → IN_PROGRESS → RESOLVED`. This document requests approval to add a waiting state and reporter closure. It does not amend `PROJECT_SPEC.md` by itself.

| From | Operation | To | Required input |
| --- | --- | --- | --- |
| OPEN | Start | IN_PROGRESS | Assigned agent; admin override requires a reason |
| IN_PROGRESS | Request information | PENDING_USER | Public question |
| PENDING_USER | Reporter replies publicly | IN_PROGRESS | Public reply; save the reply and resume together |
| PENDING_USER | Staff resumes | IN_PROGRESS | Reason for resuming without a reply |
| IN_PROGRESS | Resolve | RESOLVED | Public resolution summary |
| RESOLVED | Confirm | CLOSED | Reporter only |
| RESOLVED | Reopen | IN_PROGRESS | Reporter and public reason |

All other transitions return `409 INVALID_TRANSITION`. CLOSED is final, including for administrators. ACK, assignment, and ordinary replies/attachments are not status transitions. ACK is once per ticket, after assignment; a public staff response does not imply ACK.

Reporter confirmation and reopening remain available on existing RESOLVED records after activation. Existing records may lack a summary; display their recorded history without generating a summary or closure timestamp. Store resolution and reopening prose as public comments; put staff-only explanations in protected history. Preserve first `resolved_at`, first `first_response_at`, first `acknowledged_at` and both original SLA deadlines through reopen; later resolution cycles are recorded in history. A waiting ticket continues to accrue SLA time. A reporter sharing an attachment while waiting resumes work only after submitting a public reply. CLOSED uses its own `closed_at`.

Kanban still has three columns: OPEN → Mới tạo; IN_PROGRESS and PENDING_USER → Đang xử lý; RESOLVED and CLOSED → Đã giải quyết. Cards and detail show the actual status. Waiting, resolve, and reopen require text; use explicit dialog actions rather than drag-and-drop to invoke them.
