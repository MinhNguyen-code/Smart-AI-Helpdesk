# Ticket workflow and RBAC — PARTIAL

The rules, transaction services, frontend controls, test fixtures and five-state migration are ready for review. The production ticket router in this workspace still serves the existing three-state contract. This phase has not established a live React → Express → MySQL lifecycle.

## Baseline and reference audit

- [GitHub main](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/commit/396ffa79e48e6d968457a3549d9097fb1f372265): `396ffa79e48e6d968457a3549d9097fb1f372265`.
- [PR #2](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/pull/2): open and unmerged; its head matches the local `fix/security-ci-hardening` HEAD, `829e762ba5714755d9f3e612e53302ee760382b7`. The PR changes `ticketRoutes.js`, ticket integration coverage, API docs, public health, session cleanup and CI. Left its files intact. The workspace already had uncommitted UI and worker changes; those remain present.
- Inspected five diagrams: `Functional.png`, `Non-Functional.png`, `Use Case.png`, `Smart_IT_Helpdesk_ERD.puml`, and `Smart_IT_Helpdesk_SaaS_PROPOSED.puml`. Inspected seven original JPGs: sign-in, new ticket, Kanban, detail, dashboard, rules list and rule dialog. See [exact source mapping](../references/wireframes_mapping.md).
- The ERD's four roles, local password field, five statuses and SaaS proposal conflict with the approved single-org, three-role, Google OIDC MVP and its three-state schema. The approved priority scale is P1–P4; the older two-level spec is legacy. The original board and detail layout are retained. Five logical states would still occupy three columns.
- Reviewed the six existing migrations, ticket routes and helpers, live-role checks in auth/user/rule/analytics/notification routes, notification outbox and SLA workers, React ticket/create/notification screens, and affected fixtures. Credentials and original design files were untouched.

## Current versus target

| Area | Observed baseline | Prepared outcome | Phase status |
| --- | --- | --- | --- |
| Ticket create / priority / SLA | Transaction persists ticket, history, rule evidence, deadlines and notifications. Independent creation retries can create another ticket. | Reuse reporter-scoped request ID on retry via existing ticket code unique index. Creation audit includes version 1; triage and deadlines remain snapshots. | PARTIAL: service and staged routes; MySQL retry case unrun. |
| Read scope and current identity | End-User filtered to own tickets. Staff see all tickets. Ticket routes reload current active role per request. | Shared queue, reporter and assignee policy across list/detail/comments/downloads; re-read and lock actor for writes. | PARTIAL: policy tests pass; runtime integration blocked. |
| Claim / assign | Agent can assign self even where assignment already exists. Admin can assign active agents. | Single winning claim with row lock and version. Admin can reassign with reason; unassign only OPEN. | PARTIAL: tested policy; actual MySQL race NOT VERIFIED. |
| ACK / public vs internal | ACK distinct from first response, accessible to broad staff. PR #2 filters internal comment events for End-User. | Assigned handler only or reasoned Admin intervention. Public projection allowlists history fields and preserves the same-ticket public comment check. Internal notes never fulfill response SLA. | PARTIAL: rules pass, existing live policy unchanged. |
| Start / resolve | Sequential three-state status update, no mandatory resolution text. | Require current handler and resolution summary; preserve first ACK, first qualifying public reply and first resolution separately. | PARTIAL: state/action unit coverage; compatible integration BLOCKED on base approval. |
| Request / resume / reopen / close | MISSING. | Explicit information request; reporter reply resumes in same transaction; reporter reason to reopen; only reporter can close; CLOSED terminal. | BLOCKED on scope and migration approval. |
| Audit / version / outbox | Existing events and version checks vary by endpoint; reply notifications use a random key per request. | Version every successful mutation and attach that version to audit metadata; atomically persist ticket/history/comment/notification/outbox. Send only generic text to eligible recipients. | PARTIAL: service and fixtures prepared; durable effects NOT VERIFIED. |
| SLA monitoring | Worker emits breach alerts; no warning delivery identified. | Keep both deadlines. Preserve first-resolution cohort and scope breach alerts to Admin / responsible agents. | PARTIAL: integration staged. Warning delivery remains MISSING; no new alert class was added. |
| React and original layout | Board has three columns; role-based controls are coarse. | API capability controls for assignment/claim/ACK, public and internal drafts, waiting, resolve, reopen, confirm, server queue filters and conflict refresh. Notification menu already supports generic lifecycle title/message/link; reused. | PASS for the tested UI contract. Full live acceptance and all seven visual screens NOT VERIFIED this phase. |

## Reviewable integration

- [Workflow API and rollout proposal](../TICKET_WORKFLOW_SPEC.md), [role matrix](../ROLE_PERMISSION_MATRIX.md), [state amendment](../TICKET_STATE_MACHINE.md).
- `server/src/modules/ticketWorkflow/`: creation, policy, state transition planning, transactional mutations and read projections.
- [Integration patch](ticket-workflow-integration.patch): changes ticket routes, analytics, SLA worker recipients and the existing ticket API integration fixture. It validates against the inspected workspace; recheck against the approved base and preserve any intervening worker or frontend work. Patch sets five-state mode to false. It is not applied to this checkout.
- [Migration draft](../../server/migrations-pending/20261118000007_ticket_workflow_states.js): append two status values and add nullable `closed_at`; no data backfill. This directory is outside Knex discovery. Existing migrations stayed unchanged.
- Current `PROJECT_SPEC.md`, `API_SPEC.md` and `DATABASE_DESIGN.md` still describe the approved/runtime contract. Update them when a change is approved, applied and verified.

## Verification

| Check | Result |
| --- | --- |
| `NODE_ENV=test; npm.cmd test` (PowerShell: set `$env:NODE_ENV`) | PASS: 30/30. Initial sandboxed HTTP tests failed with loopback EACCES; rerun with loopback allowed passed. |
| `npm.cmd run test:frontend` | PASS: 8/8. Includes reporter controls, closed read-only detail, separate note/reply drafts and request ID reuse. |
| Playwright Edge, `playwright.workflow.config.js` | PASS: 1/1. Intercepted API exercised reporter confirmation and three-column grouping. No backend writes. |
| `npm.cmd run build` | PASS. Existing Three.js progress bundle triggers a chunk-size warning. |
| `git apply --check`, scratch application/syntax check, `git diff --check` | PASS. No integration hunks applied to the project. |
| `npm.cmd run db:check:test` | PASS, read-only: MySQL 8.4.13, schema `smart_it_helpdesk_new_test`, runtime identity `sih_new_test@127.0.0.1`. |
| `server/tests/integration/ticketWorkflow.test.js` | NOT VERIFIED against MySQL. Guard check skipped one test as intended with no `RUN_TICKET_WORKFLOW_DB` opt-in. Neither fixture writes nor migration ran. |
| Real Google login, email delivery and browser with live MySQL | NOT VERIFIED in this phase. |

## Owner decisions

1. Approve an integration base containing PR #2: merged main, or an explicit stack on its reviewed head. That allows the three-state-compatible patch to be integrated independently.
2. Approve the state amendment and migration plan separately. Test the expanded schema before enabling five-state writes; explicitly authorize the test migration and the fixture writes on `smart_it_helpdesk_new_test` with its approved migration/runtime identities. Development migration is a separate action.
3. Keep CLOSED final and automated priority unchanged unless a separate policy defines exceptional reopening or manual reprioritization.

No migration, seed, destructive SQL, credential change, commit, push, merge or deployment occurred.
