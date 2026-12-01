# SMART IT HELPDESK — GEMINI 4 ARGON TAKEOVER REPORT

**Audit Date:** 2026-12-01  
**Workspace:** `D:\Smart IT Helpdesk`  
**Repository:** `https://github.com/MinhNguyen-code/Smart-AI-Helpdesk.git`  
**Current Branch & HEAD:** `fix/security-ci-hardening` (`505baa8c443079ad49e1a81979f4c0c3cc10810d`)  

---

## 1. Current Project State

Smart IT Helpdesk (`Hệ thống quản lý ticket phản hồi sự cố có ưu tiên tự động`) is an existing single-organization full-stack web application built for IT incident reporting, deterministic rule-based priority classification (`P1`–`P4`), SLA target calculation and breach monitoring, specialty team routing, technical staff notifications, and SQL-backed operational analytics (including MTTA, First Response Time, MTTR, and SLA compliance).

- **Local Workspace Source of Truth:** The local working tree at `D:\Smart IT Helpdesk` contains the full integrated implementation combining:
  - Core 3-state MVP (`OPEN → IN_PROGRESS → RESOLVED`).
  - Security and CI hardening (`fix/security-ci-hardening`, PR #2).
  - Real Google OIDC 3-role acceptance fixes (PR #3).
  - SLA worker graceful shutdown and exponential backoff lifecycle (PR #4).
  - Vietnamese direct negation filtering in priority classification (PR #5).
  - Availability campaign logging and CI recovery/restore evidence (PR #6).
  - Specialty support unit routing and workload auto-assignment (`20261125000007_add_ticket_routing.js`, PR #7).
  - Post-audit stabilization fixes (`F1`–`F5` from 2026-11-26): Vite dev-server file serving allowlist/deny rules, idempotent `P1`–`P4` SLA policy seeding, server-side ticket search/filter/sort/pagination across the authorized queue, mobile skip-link focus positioning, and updated Playwright regression suites.
  - Draft 5-state workflow modules (`server/src/modules/ticketWorkflow/`, `server/migrations-pending/20261118000007_ticket_workflow_states.js`) that remain intentionally unmounted pending owner activation.
  - Prototype UI workspace in `modern-saas-ui/` alongside current React frontend in `src/`.

---

## 2. Existing Technology Stack

| Layer | Technology & Version | Purpose |
|---|---|---|
| Frontend | React `^18.3.1`, Vite `^7.3.8`, React Router DOM `^7.18.5` | SPA client, routing, dev preview mode (`?preview=1` in dev only) |
| Styling & UI | Tailwind CSS `^3.4.17`, Lucide React `^0.475.0`, Recharts `^2.15.1` | Design tokens, icons, analytics charts |
| Backend Runtime | Node.js (ESM `"type": "module"`), Express `^4.21.2` | REST API under `/api/v1` |
| Database & Query | MySQL 8.x, Knex.js `^3.1.0`, `mysql2` `^3.12.0` | Relational persistence, transactions, row-level locking, migrations |
| Authentication | `openid-client` `^6.8.9`, `express-session` `^1.18.1` | Google OIDC Authorization Code Flow + PKCE, state, nonce, MySQL session store |
| Security Middleware | `helmet` `^8.0.0`, `cors` `^2.8.5`, `express-rate-limit` `^7.5.0`, custom CSRF | HTTP headers, CORS origin lock, rate limiting, CSRF + Origin verification |
| File Uploads | `multer` `^2.5.0` (memory storage + magic-byte inspection) | Private image attachments (`PNG`, `JPEG`, `WebP` up to 10 MB) |
| Email & Workers | `nodemailer` `^10.6.0`, custom SLA & Email workers | Transactional `email_outbox` processor and paginated SLA breach scanner |
| Testing | Node.js Test Runner (`node --test`), Supertest `^7.0.0`, Vitest `^5.1.0`, React Testing Library `^16.3.3`, Playwright `^1.65.0` | Unit, API, MySQL integration, component, and E2E browser contract tests |

---

## 3. Implemented Functionality

1. **Google OIDC & Session Security:**
   - Authorization Code Flow with PKCE (`S256`), `state`, `nonce`, and 10-minute login transaction expiry.
   - Strict verified email (`email_verified === true`) and allowlist lookup (`users.is_active = true`).
   - First-login binding of `google_sub` with immutable subject check on subsequent logins.
   - Session regeneration on login, MySQL-backed `DatabaseSessionStore` with batched expired-session pruning, and CSRF token + `Origin` header enforcement on all state-changing requests.
2. **User & Role Management (`ADMIN`, `IT_AGENT`, `END_USER`):**
   - Admin user allowlist creation (`POST /api/v1/users`), role and active-flag updates (`PATCH /api/v1/users/:id`), self-lockout prevention, and `audit_logs` recording.
3. **Ticket Lifecycle & Automatic Priority Engine:**
   - Ticket creation (`POST /api/v1/tickets`) with atomic transaction saving ticket, initial history (`CREATED`, `ROUTED`), priority snapshot (`priority_reason`, `priority_evidence`), SLA deadlines (`response_deadline_at`, `resolution_deadline_at`), notifications, email outbox rows, and audit logs.
   - Vietnamese Unicode NFD phrase normalization (`đ → d`, accent stripping, clause boundary splitting, direct negation prefix exclusion: `khong bi`, `khong con`, `da het`, `chua`).
   - Deterministic `P1`–`P4` classification (`organization` impact forces `P1`; highest matched active rule priority; default `P3`).
4. **Ticket Search, Filtering, Sorting & Pagination:**
   - Authorized queue scoping (`all`, `mine`, `team`, `review`), search by `title` or `ticket_code`, priority filter (`P1`–`P4`), status filter, routing status filter, global sorting (`newest`, `sla`, `priority`), 30-item pagination, and staff queue counts.
5. **Ticket Detail, Conversation, Acknowledgments & Attachments:**
   - Public and internal comments (`visibility: 'public' | 'internal'`), with strict filtering of internal comments and internal `COMMENT_ADDED` / `ROUTED` history events from `END_USER` and unauthorized out-of-unit agents.
   - Explicit ticket acknowledgment (`POST /api/v1/tickets/:id/acknowledge`) recording `acknowledged_at` for MTTA, distinct from `first_response_at` (first public staff reply) and `resolved_at` (MTTR).
   - Optimistic concurrency control (`version` checks) and `FOR UPDATE` row locking on assignment, acknowledgment, status transition, and routing updates.
   - Private attachment upload and download (`server/private-uploads/`) with PNG/JPEG/WebP magic-byte verification, UUID storage names, and `nosniff` authenticated download streams.
6. **Specialty Team Routing (`TICKET_ROUTING_ENABLED`):**
   - Support units (`NETWORK`, `APPLICATION_LMS`, `HARDWARE_ONSITE`, `ACCOUNT_ACCESS`), unit memberships, agent availability toggles, category-to-unit routes with technical keywords, automatic category inference when uniquely matched, conflict/ambiguity detection (`REVIEW_REQUIRED`), and least-open-workload auto-assignment (`ASSIGNED` vs `TEAM_QUEUE`).
7. **Rules & SLA Administration:**
   - Admin CRUD for `priority_rules` and updates for `sla_policies` (`P1`–`P4`) with audit logging.
8. **Notifications, SLA Breach Worker & Email Outbox Worker:**
   - In-app notification inbox (`GET /api/v1/notifications`, mark single/all read).
   - `slaWorker.js` paginated scan (`limit 100`), deduplicated `SLA_BREACH` notifications (`sla:{ticketId}:{response|resolution}:{recipientId}`), exponential backoff on errors, and graceful shutdown.
   - `emailWorker.js` lease-locked (`FOR UPDATE SKIP LOCKED`) outbox processor with exponential retry backoff up to 8 attempts.
9. **Admin SQL Analytics:**
   - `/api/v1/analytics/summary`, `/daily`, `/priorities`, `/categories` computed directly in MySQL over validated 1–366 day date ranges.

---

## 4. Existing Backend Architecture & Identified Architectural Debt

### Current Structure (`server/src/`)
```text
server/src/
├── app.js
├── index.js
├── config/index.js
├── db/
│   ├── index.js
│   ├── sessionStore.js
│   └── targetPolicy.js
├── middleware/
│   ├── authMiddleware.js
│   ├── csrf.js
│   └── errorHandler.js
├── modules/
│   ├── analyticsRoutes.js
│   ├── authRoutes.js
│   ├── notificationRoutes.js
│   ├── notificationService.js
│   ├── ruleRoutes.js
│   ├── ticketListQuery.js
│   ├── ticketPolicy.js
│   ├── ticketRoutes.js
│   ├── userRoutes.js
│   ├── routing/
│   │   ├── routingPolicy.js
│   │   ├── routingRoutes.js
│   │   └── routingService.js
│   ├── system/
│   │   └── systemRoutes.js
│   └── ticketWorkflow/          # Unmounted 5-state draft
└── workers/
    ├── emailWorker.js
    └── slaWorker.js
```

### Architectural & SOLID Findings (Why Backend Refactoring Is Needed)
1. **Fat Route Handlers Mixing HTTP, Validation, Domain Logic, and SQL (SRP & DIP Violations):**
   - `ticketRoutes.js` (285 lines), `routingRoutes.js` (187 lines), `ruleRoutes.js`, `userRoutes.js`, `analyticsRoutes.js`, `notificationRoutes.js`, and `authRoutes.js` embed Express route definitions, input validation, active-user resolution, Knex transactions, raw SQL queries, filesystem I/O, and response formatting in single files.
2. **Repeated Active-User Verification Middleware Across Route Files (DRY & SRP):**
   - `userRoutes.js`, `ruleRoutes.js`, `notificationRoutes.js`, `analyticsRoutes.js`, `ticketRoutes.js`, and `routingRoutes.js` each implement their own active-user DB lookup (`db('users').where({ id: req.session.user.id, is_active: true })`) and role checks with inconsistent error codes/messages.
3. **Ad-hoc Error Construction:**
   - Every route file defines its own `fail(statusCode, message)` or `routingError(statusCode, code, message)` helper using `Object.assign(new Error(...))`.
4. **Direct Knex Queries Scattered Across HTTP & Worker Layers (Missing Repository Layer):**
   - No repository abstraction exists; controllers/routes directly construct Knex queries and transactions against `users`, `tickets`, `ticket_comments`, `ticket_attachments`, `ticket_history`, `priority_rules`, `sla_policies`, `notifications`, `email_outbox`, `audit_logs`, `routing_settings`, `support_units`, `support_unit_memberships`, and `category_unit_routes`.
5. **Coupled Attachment Storage & Multer Handling Inside `ticketRoutes.js`:**
   - Magic-byte detection (`detectedType`), filesystem file creation/cleanup, and Multer middleware are inline in `ticketRoutes.js`.

---

## 5. Completed Tests & Verification State

- **Backend Unit Tests (`server/tests/unit/*.test.js`):** 37/37 passing in sandbox (`availabilityLog`, `businessHours`, `ciDatabaseEvidence`, `config`, `csrf`, `referenceSeed`, `routingCiGuard`, `routingPolicy`, `sessionStore`, `slaWorkerLifecycle`, `targetPolicy`, `ticketListQuery`, `ticketPolicy`, `ticketWorkflow`).
- **Backend API Tests (`server/tests/api/*.test.js`):** `auth.test.js` and `health.test.js` (using Supertest; requires loopback TCP socket bind/connect).
- **MySQL Integration Tests (`server/tests/integration/*.test.js`):** 14 integration test files verified in isolated MySQL CI service (`19/19` cases in PR #7 CI run `45598203904`, plus `setupAndTicketList.test.js` guarded by `assertCiEvidenceEnvironment` so destructive fixtures never run against the local development database).
- **Frontend Unit/Component Tests (`src/**/*.test.jsx`):** 9 test files / 24 tests with Vitest & React Testing Library.
- **Playwright Browser Suites (`e2e/*.spec.js`):** 28/28 browser tests verified in stabilization report (`test:browser`, `test:browser:routing`, `test:browser:production`).

---

## 6. Known Defects & Technical Debt

1. **Monolithic Route Modules:** Business logic and SQL queries are tightly coupled to Express handlers in `server/src/modules/*Routes.js`.
2. **Unpublished Local Stabilization Fixes:** The local workspace has uncommitted changes across 40 tracked files and multiple new untracked files (`F1`–`F5` fixes, routing migration & modules, tests, and documentation) while `HEAD` points to `fix/security-ci-hardening@505baa8`.
3. **Draft 5-State Workflow (`ticketWorkflow/`):** Exists as an unmounted draft in `server/src/modules/ticketWorkflow/` and `server/migrations-pending/`; must remain isolated from the active 3-state MVP contract unless explicitly enabled.
4. **Operational / External Dependencies Deferred by Owner:**
   - Live SMTP credentials are not configured (`emailWorker` tested via fake sender in integration tests; 10 pending rows in local `email_outbox`).
   - Production hosting/reverse-proxy target policy (`targets.production`) is documented in `docs/DEPLOYMENT_GUIDE.md` but not yet provisioned.
   - Real Google E2E acceptance for multi-agent specialty routing uses 5 synthetic `[TEST]` agent profiles locally that do not have bound Google OAuth identities.

---

## 7. Git Synchronization Status

- **Remote:** `origin` → `https://github.com/MinhNguyen-code/Smart-AI-Helpdesk.git`
- **Current Branch:** `fix/security-ci-hardening` tracking `origin/fix/security-ci-hardening` at commit `505baa8` (`ci: run MySQL integration tests in isolated service`).
- **Other Local Branches:**
  - `main` (`64a9dec`, behind `origin/main` by 2 commits; `origin/main` is at `396ffa7`).
  - `chore/repository-organization` (`c682a57`)
  - `codex/ci-recovery-load-evidence` (`c4074dd`)
  - `codex/defense-ui` (`e79a9dd`)
  - `codex/priority-negation-hotfix` (`bd519b7`)
  - `codex/sla-worker-lifecycle` (`d107532`)
  - `codex/ticket-specialty-routing` (`f0f66a4`)
  - `codex/ui-live-acceptance` (`0888d74`)
- **Working Tree Policy:** The local working tree is the authoritative synthesis of all branches plus the 2026-11-26 stabilization fixes. Per instructions, no `git reset`, `git clean`, commit, push, or merge will be performed without explicit authorization.

---

## 8. Recommended Next Development Tasks (Execution Plan)

1. **Stage 2 — Architecture Planning:** Document target layered modular monolith architecture (`docs/backend-refactor/TARGET_ARCHITECTURE.md`, `MODULE_MAPPING.md`, `SOLID_ANALYSIS.md`).
2. **Stage 3 — Shared Infrastructure:** Extract standardized `AppError` hierarchy (`server/src/errors/`), domain constants (`server/src/constants/`), async handler & shared utilities (`server/src/utils/`), and active-user verification into `authMiddleware.js`.
3. **Stage 4 — Domain Policies & Repositories:** Centralize all Knex persistence into dedicated repositories (`server/src/repositories/`) and pure domain rules into policies (`server/src/policies/`).
4. **Stage 5 — Application Services & Integrations:** Extract Express-independent business logic into services (`server/src/services/`) and external adapters (`server/src/integrations/` for Google OIDC, filesystem attachment storage, and SMTP transport).
5. **Stage 6 — HTTP Layer (Validators, Controllers, Routes, Middleware):** Create input validators (`server/src/validators/`), thin HTTP controllers (`server/src/controllers/`), clean route modules (`server/src/routes/`), and preserve backward-compatible re-exports at legacy `server/src/modules/*` paths so all existing tests and scripts continue to work unchanged.
6. **Stage 7 — Background Processing:** Refactor `slaWorker.js` and `emailWorker.js` to delegate persistence and domain rules through the extracted services/repositories while keeping their exact retry, locking, and lifecycle contracts.
7. **Stage 8 & 9 — Regression Testing & Documentation:** Run unit, API, frontend, browser, and build suites; add architecture unit tests for extracted layers; produce `REGRESSION_REPORT.md`, `FINAL_REPORT.md`, and update `docs/ARCHITECTURE.md`.
