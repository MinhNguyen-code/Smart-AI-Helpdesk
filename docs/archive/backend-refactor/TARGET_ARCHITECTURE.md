# SMART IT HELPDESK — TARGET BACKEND ARCHITECTURE

## 1. Architectural Pattern

The backend follows a **Layered Architecture + Modular Monolith + Repository Pattern + SOLID** design within the existing Node.js (ESM) / Express / Knex / MySQL stack.

```text
HTTP Request
  │
  ▼
Middleware Pipeline (Helmet, CORS, RateLimiter, BodyParser, Session, CSRF, Auth/ActiveUser Guard)
  │
  ▼
Routes (server/src/routes/*Routes.js)
  │
  ▼
Validators (server/src/validators/*Validator.js) & Controllers (server/src/controllers/*Controller.js)
  │
  ▼
Application Services (server/src/services/*Service.js)
  ├──► Domain Policies (server/src/policies/*Policy.js)
  ├──► External Integrations (server/src/integrations/*)
  │
  ▼
Repositories (server/src/repositories/*Repository.js)
  │
  ▼
MySQL 8.x (via Knex query builder & explicit transactions)
```

Background workers (`server/src/workers/slaWorker.js`, `server/src/workers/emailWorker.js`) act as independent entry points on the same level as Controllers, invoking Application Services and Repositories without depending on Express HTTP objects.

---

## 2. Directory Structure (`server/src/`)

```text
server/src/
├── app.js                                # Express app wiring & middleware pipeline
├── index.js                              # HTTP server bootstrap & graceful shutdown
├── config/
│   └── index.js                          # Environment, DB, Session, OAuth, Upload, SMTP config
├── constants/
│   └── domainConstants.js                # Roles, priorities, statuses, impacts, routing constants
├── errors/
│   └── AppError.js                       # Standardized HTTP/Domain error classes & factories
├── utils/
│   ├── asyncHandler.js                   # Promise error forwarding wrapper for Express
│   ├── dateRange.js                      # UTC date parsing & range validation
│   └── imageSignature.js                 # Magic-byte PNG/JPEG/WebP inspection & filename sanitization
├── db/
│   ├── index.js                          # Knex instance, health check, target DB verification
│   ├── sessionStore.js                   # MySQL persistent session store
│   └── targetPolicy.js                   # Strict DB schema & user identity verification
├── policies/
│   ├── ticketPolicy.js                   # Vietnamese phrase normalization, priority engine, SLA math, lifecycle transitions
│   └── routingPolicy.js                  # Specialty unit decision, keyword negation check, least-load agent selection
├── validators/
│   ├── userValidator.js                  # User approval & role/active update validation
│   ├── ruleValidator.js                  # Priority rule & SLA policy input validation
│   ├── ticketValidator.js                # Ticket creation, comment, assign, status, ack & list filter validation
│   ├── routingValidator.js               # Routing settings, availability & manual reroute validation
│   ├── notificationValidator.js          # Notification ID validation
│   └── analyticsValidator.js             # Analytics date range query validation
├── repositories/
│   ├── userRepository.js                 # users table queries & locks
│   ├── categoryRepository.js             # categories table queries
│   ├── ticketRepository.js               # tickets table CRUD, list queries, queue counts & workload counts
│   ├── commentRepository.js              # ticket_comments table queries
│   ├── attachmentRepository.js           # ticket_attachments table queries
│   ├── historyRepository.js              # ticket_history table queries & privacy-filtered reads
│   ├── ruleRepository.js                 # priority_rules table queries
│   ├── slaRepository.js                  # sla_policies table queries & locks
│   ├── notificationRepository.js         # notifications table queries & deduplication checks
│   ├── emailOutboxRepository.js          # email_outbox table lease claiming & state updates
│   ├── auditRepository.js                # audit_logs table inserts
│   ├── routingRepository.js              # routing_settings, support_units, memberships, category_unit_routes
│   └── analyticsRepository.js            # SQL aggregation queries for summary, daily, priorities, categories
├── integrations/
│   ├── googleOidcClient.js               # OpenID Connect discovery, PKCE auth URL & token exchange
│   ├── attachmentStorage.js              # Private filesystem storage (write, read, unlink)
│   └── smtpTransport.js                  # Nodemailer SMTP transport factory
├── services/
│   ├── systemService.js                  # Liveness & readiness evaluation with state transition logging
│   ├── authService.js                    # OIDC login initiation, callback binding, current user lookup
│   ├── userService.js                    # Admin user listing, approval & role/status updates
│   ├── ruleService.js                    # Admin priority rules CRUD
│   ├── slaService.js                     # Admin SLA policy listing, updates & SLA breach scanning
│   ├── notificationService.js            # Transactional notification + outbox creation & user inbox operations
│   ├── emailOutboxService.js             # Outbox lease processing, retry backoff & delivery handling
│   ├── routingService.js                 # Specialty routing allocation, permissions, presentation & settings
│   ├── ticketService.js                  # Ticket creation, listing, detail, comments, assign, ack, status
│   ├── attachmentService.js              # Authorized ticket attachment upload & download orchestration
│   └── analyticsService.js               # Admin operational analytics service
├── controllers/
│   ├── systemController.js               # /health, /ready handlers
│   ├── authController.js                 # /auth/google, /auth/google/callback, /auth/me, /auth/logout
│   ├── userController.js                 # /users handlers
│   ├── ruleController.js                 # /rules & /sla/policies handlers
│   ├── notificationController.js         # /notifications handlers
│   ├── routingController.js              # /routing/* & /tickets/:id/routing handlers
│   ├── ticketController.js               # /categories, /agents, /tickets/* handlers
│   ├── attachmentController.js           # /tickets/:id/attachments/* handlers
│   └── analyticsController.js            # /analytics/* handlers
├── routes/
│   ├── systemRoutes.js                   # System health & readiness router
│   ├── authRoutes.js                     # Authentication router
│   ├── userRoutes.js                     # Admin user management router
│   ├── ruleRoutes.js                     # Admin rules & SLA policy router
│   ├── notificationRoutes.js             # Notifications router
│   ├── routingRoutes.js                  # Specialty routing router
│   ├── ticketRoutes.js                   # Tickets, comments & attachments router
│   ├── analyticsRoutes.js                # Analytics router
│   └── index.js                          # API v1 route aggregator
├── middleware/
│   ├── authMiddleware.js                 # requireAuth, requireRole, loadActiveUser, requireActiveRole
│   ├── csrf.js                           # CSRF token issuance & timing-safe Origin/token verification
│   ├── errorHandler.js                   # Centralized error sanitizer & 404 handler
│   └── uploadMiddleware.js               # Multer single-image memory upload middleware
├── workers/
│   ├── slaWorker.js                      # Paginated SLA breach worker & CLI runner
│   └── emailWorker.js                    # Email outbox worker & CLI runner
└── modules/                              # Backward-compatible re-export bridges for legacy imports & draft ticketWorkflow
```

---

## 3. Layer Responsibilities & Contracts

1. **Middleware (`server/src/middleware/`):**
   - Enforces transport security (`helmet`, `cors`, `rateLimit`), session loading, CSRF verification, session authentication (`requireAuth`), active-account database verification (`loadActiveUser`), and role authorization (`requireActiveRole`).
2. **Routes (`server/src/routes/`):**
   - Declaratively maps HTTP verbs and paths to middleware and controller actions. Contains zero business or SQL logic.
3. **Validators (`server/src/validators/`):**
   - Pure functions that validate and normalize untrusted request payloads/queries, throwing `AppError(400, ...)` on malformed input before any database call.
4. **Controllers (`server/src/controllers/`):**
   - Extracts HTTP inputs (`req.params`, `req.query`, `req.body`, `req.user`, `req.file`, `req.session`), calls Validators and Application Services, and writes the HTTP response (`res.status().json()`).
5. **Services (`server/src/services/`):**
   - Express-agnostic orchestration of use cases. Coordinates Domain Policies, Repositories, Integrations, and explicit database transactions (`db.transaction` / `routingTransaction`).
6. **Policies (`server/src/policies/`):**
   - Pure, deterministic domain logic with zero I/O (Vietnamese phrase normalization, rule-based priority classification, SLA deadline calculation, status transition state machine, specialty routing unit decision, and workload candidate selection).
7. **Repositories (`server/src/repositories/`):**
   - Encapsulates all Knex table queries and row-level lock clauses (`forUpdate`, `forShare`, `skipLocked`). Accepts an optional transaction or database client (`trx = db`) so services can compose multi-repository transactions cleanly.
8. **Integrations (`server/src/integrations/`):**
   - Wraps external I/O boundaries: Google OIDC discovery/token verification (`openid-client`), private filesystem storage (`node:fs/promises`), and SMTP transport (`nodemailer`).
