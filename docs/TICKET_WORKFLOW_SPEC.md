# Ticket workflow integration proposal

> HISTORICAL proposal (03/12/2026). Six-migration/open-PR/integration gates và no-SLA-pause là snapshot cũ. Source đã có migration 008, pause compensation và tích hợp router; applied migrations/flags ở IMPLEMENTATION_STATUS.md. Theo Codex.md, PROJECT_SPEC.md và conflict register trước khi dùng proposal; không tự áp lại patch hoặc kích hoạt flag.

Review this with the [permission matrix](ROLE_PERMISSION_MATRIX.md) and [state machine amendment](TICKET_STATE_MACHINE.md). The currently mounted API is documented separately in `API_SPEC.md`.

## Proposed API

All paths below use `/api/v1`, an active signed-in user, and the existing origin and CSRF protections for writes. Mutations require the current positive integer `version` (`multipart/form-data` uses its decimal string). Ticket IDs must be positive integers. Responses use existing JSON shape with additive fields; clients must reload detail after a successful mutation, or on a 409 before attempting a new action.

| Method/path | Request and response | Permissions and side effects |
| --- | --- | --- |
| GET /tickets | Existing page envelope; optional `scope=unassigned\|mine\|all`, exact status filter, authorized rows | `mine` = reported for End-User, assigned for agents; Admin `all` default; agent default = all authorized views |
| GET /tickets/:id | Existing detail + `allowed_actions` and truthful status | Uses server policy; strip nonpublic notes/evidence from reporter projection |
| POST /tickets | Existing JSON plus optional UUID v4 `request_id`; 201 first create, 200 replay | Preserve triage/deadline snapshots and initial history/outbox; add audit version 1; reuse with different ticket fields returns 409 |
| PATCH /tickets/:id/assign | `{assignee_id, version, reason?}` → 200 ticket; `null` removes assignment | Agent self-claim vs Admin assignment; notify new eligible assignee; no duplicate on retry |
| POST /tickets/:id/acknowledge | `{version, reason?}` → 200 ticket | Assigned handler; sets ACK only |
| POST /tickets/:id/comments | `{message, visibility?, version, reason?}` → 201 comment | Assigned handler or reporter as allowed; public reply notifies counterpart; reporter reply from PENDING_USER atomically resumes |
| PATCH /tickets/:id/status | `{status, version, message?, reason?, override_reason?}` → 200 ticket | Message for request/resolve; reason for staff resume/reopen; separate oversight reason on text-bearing actions. Public notices for new request, resolution, closure and reopen |
| POST /tickets/:id/attachments | Multipart `file`, `version`, optional `reason`; 201 attachment | Authorized nonterminal ticket; use existing private storage, cleanup and content validation |

Write errors: `400 INVALID_INPUT`, `401 ACCOUNT_INACTIVE`, `403 ACTION_FORBIDDEN`, `404 TICKET_NOT_FOUND`, `409 STALE_VERSION`, `409 INVALID_TRANSITION`, `409 INVALID_TICKET_STATE`, `409 ASSIGNMENT_UNCHANGED`, `409 REQUEST_ID_REUSED`, `503 SLA_POLICY_UNAVAILABLE`. Preserve the existing upload size/type errors. Unsupported new statuses stay disabled in compatible mode. User text is trimmed, nonempty when required, and capped at 10,000 characters (public messages) or 1,000 (reasons).

## Transaction boundary

Lock ticket, then current actor and any proposed assignee. Validate scope, version, state and permission before writes. A change increments the ticket version once, and all resulting history and audit writes use that version (stored in audit JSON); the ticket history table remains append-only from the application. Comments, version, history, audit, notification and email outbox are committed together. Version and existing unique notification keys derived from ticket/version/event/recipient prevent retry duplication for versioned commands. For creation retries, derive the 32-character ticket code from the reporter ID and client UUID and use the existing unique index; account scope and immutable request fields are checked on replay. Unkeyed requests retain baseline behavior. Neither mechanism promises exactly-once external SMTP delivery.

Public staff reply time includes a public question or resolution posted as a comment. Internal messages and ACK never satisfy response SLA. Public staff messages notify the reporter. Reporter replies, closure and reopening notify the assignee (active Admin fallback if nobody eligible is assigned). Internal notes do not generate notifications. Send a generic assignment notice to the new assignee. Notify active assigned staff and Admin on SLA breach; when unassigned, active agents remain eligible. Do not send internal notes, reasons or comment text in notification/outbox payloads. Recheck existing notification access on ticket link opening.

## Database approval

Six existing migrations are preserved. The new draft belongs after `20261116000006_email_outbox.js` and is stored outside Knex discovery. Append `PENDING_USER` and `CLOSED` to the existing status enum to preserve the original ordinals; add nullable UTC `closed_at`. Existing IDs, versions, statuses, text, deadlines and timestamps need no backfill. Existing status/assignee/reporter indexes remain valid; validate realistic queue plans before adding a composite index. Do not make historic fields required by DDL. No tenant schema or credentials are involved.

After explicit approval, verify isolated MySQL identity against `targetPolicy.js` and confirm the migration account separately from runtime. On the isolated test database, capture enum definition, schema version, status counts and existing timestamp checksums. Measure DDL/metadata lock behavior on representative data, because MySQL DDL commits independently. Recheck these data after migration and run authorized integration tests before enabling five-state application code. Pause incompatible API replicas/workers during activation. Before any new states are written the expanded schema tolerates old clients; after that, old clients are unsafe. Recovery should use a compatible forward release or a separately approved backup restore, never blind enum contraction. Reconcile analytics so CLOSED counts and a reopened ticket keeps its first recorded SLA result.

## Integration gate

PR #2 is open and changes the current ticket router and its integration tests. Apply the compatible integration on an owner-approved base that includes PR #2 (merged main or explicitly approved stack on its head). Retain its history privacy regression and public health/session/CI changes. Turn on five-state writes only after that base, the scope amendment, the migration rollout and isolated test plan are approved.
