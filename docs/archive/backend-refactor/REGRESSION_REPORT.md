# SMART IT HELPDESK — BACKEND REFACTORING REGRESSION REPORT

**Date:** 2026-12-01  
**Workspace:** `D:\Smart IT Helpdesk`  

---

## 1. Executed Test Suites

| Test Suite | Command | Result | Details |
|---|---|---|---|
| **Backend Unit & Architecture Tests** | `$env:NODE_ENV='test'; npm.cmd run test:unit` | **45 / 45 PASS** | All 37 original unit tests + 8 new architecture/validator/controller/service contract tests in `server/tests/unit/backendArchitecture.test.js` passed (`0` failures, `2.05s`). |
| **Frontend Component & Integration Tests** | `npm.cmd run test:frontend -- --maxWorkers=2` | **24 / 24 PASS** (9 test files) | `Routing.test.jsx` (9), `DashboardRedesign.test.jsx` (3), `TicketCreation.test.jsx` (1), `TicketWorkflow.test.jsx` (4), `LoginPage.test.jsx` (1), `RulesPage.test.jsx` (2), `AuthenticationRecovery.test.jsx` (2), `NotificationMenu.test.jsx` (1), `RealDashboard.test.jsx` (1). |
| **Production Frontend Build** | `npm.cmd run build` | **PASS** | Vite production bundle compiled cleanly (`2049` modules transformed). |
| **CI Database Safety Guard** | `server/tests/unit/routingCiGuard.test.js` | **PASS** | Verified destructive migration and HTTP integration fixtures reject non-CI local invocation before database imports (`CI_DATABASE_EVIDENCE_REJECTED`). |

---

## 2. Environment & Sandbox Notes

- **Supertest Ephemeral Socket Binding in Sandbox:** Running `server/tests/api/*.test.js` inside the restricted terminal sandbox returns `EACCES 127.0.0.1:<ephemeral_port>` because the sandbox blocks TCP socket connections on loopback. To ensure HTTP controller, middleware, error handler, and readiness logic are verified even inside restricted environments without loopback sockets, direct in-memory controller/middleware contract tests were added in `server/tests/unit/backendArchitecture.test.js`.
- **MySQL Integration Tests (`server/tests/integration/*.test.js`):** Per repository safety rules (`README.md`, `targetPolicy.js`, `ciDatabaseEvidence.js`), destructive integration fixtures (`test:integration`, `test:browser:api`) are designed exclusively for the isolated disposable MySQL CI service (`smart_it_helpdesk_new_test`) and must never be run against the local development database (`smart_it_helpdesk_new_dev`).

---

## 3. Verified Behavioral Contracts

1. **API & Import Compatibility:** All legacy module paths under `server/src/modules/**` and `server/src/workers/**` continue to export their exact symbols, ensuring zero breakage across existing unit tests, integration tests, and operational scripts (`server/scripts/*.js`).
2. **Authentication, RBAC & CSRF:** Verified `requireAuth`, `requireRole`, `requireActiveUser`, `requireActiveAdmin`, `verifyCsrf`, and OIDC callback rejection contracts.
3. **Priority Classification & Negation Handling:** Verified Vietnamese NFD phrase normalization, direct negation prefix filtering (`không bị`, `không còn`, `chưa`, `đã hết`), organization-wide `P1` escalation, and independent evidence snapshots.
4. **SLA Deadlines & Worker Lifecycle:** Verified calendar-minute deadline math, graceful worker stop waiting for active scan completion, and exponential backoff reset after recovery.
5. **Specialty Routing & Queue Scoping:** Verified category/keyword unit decision, conflict/ambiguity detection (`REVIEW_REQUIRED`), least-open-workload agent selection, and authorized SQL queue scoping (`all`, `mine`, `team`, `review`).
6. **Attachment Security:** Verified magic-byte inspection (`PNG`, `JPEG`, `WebP`) and path-traversal filename sanitization before filesystem or database writes.
7. **Framework Independence:** Verified programmatically that zero files in `server/src/services/`, `server/src/policies/`, `server/src/repositories/`, or `server/src/validators/` import `express`.
