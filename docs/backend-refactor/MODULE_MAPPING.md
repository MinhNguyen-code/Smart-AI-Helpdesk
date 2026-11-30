# SMART IT HELPDESK — BACKEND MODULE MIGRATION MAPPING

## 1. File-by-File Migration Mapping

| Legacy File (`server/src/...`) | Extracted Responsibilities | New Target Files (`server/src/...`) | Compatibility Strategy |
|---|---|---|---|
| `modules/ticketPolicy.js` | Vietnamese normalization, priority classification, SLA deadline math, 3-state transition validation | `policies/ticketPolicy.js`, `constants/domainConstants.js`, `errors/AppError.js` | `modules/ticketPolicy.js` re-exports all symbols from `policies/ticketPolicy.js` |
| `modules/ticketListQuery.js` | Ticket list query validation, queue scope filtering, search/priority filtering, sorting | `validators/ticketValidator.js`, `repositories/ticketRepository.js` | `modules/ticketListQuery.js` re-exports `ticketListOptions`, `scopeTicketList`, `filterTicketList`, `sortTicketList` |
| `modules/notificationService.js` | Transactional notification + email outbox insertion | `services/notificationService.js`, `repositories/notificationRepository.js`, `repositories/emailOutboxRepository.js` | `modules/notificationService.js` re-exports `createNotifications` from `services/notificationService.js` |
| `modules/routing/routingPolicy.js` | Routing feature flag check, unit decision engine, agent workload selector, default routes | `policies/routingPolicy.js`, `errors/AppError.js` | `modules/routing/routingPolicy.js` re-exports all symbols from `policies/routingPolicy.js` |
| `modules/routing/routingService.js` | Routing lock, agent allocation, initial routing, RBAC/unit permissions, ticket presentation | `services/routingService.js`, `repositories/routingRepository.js` | `modules/routing/routingService.js` re-exports all symbols from `services/routingService.js` |
| `modules/routing/routingRoutes.js` | Routing HTTP endpoints, settings validation, availability & manual ticket rerouting | `validators/routingValidator.js`, `services/routingService.js`, `controllers/routingController.js`, `routes/routingRoutes.js` | `modules/routing/routingRoutes.js` re-exports `routes/routingRoutes.js` |
| `modules/system/systemRoutes.js` | `/health` and `/ready` probes + readiness transition logging | `services/systemService.js`, `controllers/systemController.js`, `routes/systemRoutes.js` | `modules/system/systemRoutes.js` re-exports `createSystemRouter` and default router |
| `modules/authRoutes.js` | Google OIDC login redirect, callback token exchange, allowlist binding, `/me`, `/logout` | `integrations/googleOidcClient.js`, `services/authService.js`, `controllers/authController.js`, `routes/authRoutes.js`, `repositories/userRepository.js` | `modules/authRoutes.js` re-exports `routes/authRoutes.js` |
| `modules/userRoutes.js` | Admin user listing, allowlist onboarding, role & active status updates | `validators/userValidator.js`, `services/userService.js`, `repositories/userRepository.js`, `repositories/auditRepository.js`, `controllers/userController.js`, `routes/userRoutes.js` | `modules/userRoutes.js` re-exports `routes/userRoutes.js` |
| `modules/ruleRoutes.js` | Admin priority rule CRUD & SLA policy updates | `validators/ruleValidator.js`, `services/ruleService.js`, `services/slaService.js`, `repositories/ruleRepository.js`, `repositories/slaRepository.js`, `controllers/ruleController.js`, `routes/ruleRoutes.js` | `modules/ruleRoutes.js` re-exports `routes/ruleRoutes.js` |
| `modules/notificationRoutes.js` | User notification inbox list, mark-read, mark-all-read | `validators/notificationValidator.js`, `services/notificationService.js`, `repositories/notificationRepository.js`, `controllers/notificationController.js`, `routes/notificationRoutes.js` | `modules/notificationRoutes.js` re-exports `routes/notificationRoutes.js` |
| `modules/analyticsRoutes.js` | Date range parsing & Admin SQL analytics (`/summary`, `/daily`, `/priorities`, `/categories`) | `utils/dateRange.js`, `validators/analyticsValidator.js`, `repositories/analyticsRepository.js`, `services/analyticsService.js`, `controllers/analyticsController.js`, `routes/analyticsRoutes.js` | `modules/analyticsRoutes.js` re-exports `routes/analyticsRoutes.js` |
| `modules/ticketRoutes.js` | Categories, agents, ticket list/create/detail, comments, assign, acknowledge, status, attachments | `middleware/uploadMiddleware.js`, `utils/imageSignature.js`, `integrations/attachmentStorage.js`, `validators/ticketValidator.js`, `repositories/ticketRepository.js`, `repositories/commentRepository.js`, `repositories/attachmentRepository.js`, `repositories/historyRepository.js`, `repositories/categoryRepository.js`, `services/ticketService.js`, `services/attachmentService.js`, `controllers/ticketController.js`, `controllers/attachmentController.js`, `routes/ticketRoutes.js` | `modules/ticketRoutes.js` re-exports `routes/ticketRoutes.js` |
| `workers/slaWorker.js` | SLA breach detection query & worker polling loop | `services/slaService.js` (`runSlaCheck`), `workers/slaWorker.js` | `workers/slaWorker.js` exports `runSlaCheck` and `startSlaWorker` unchanged |
| `workers/emailWorker.js` | Email outbox lease processor, SMTP transport factory & worker polling loop | `integrations/smtpTransport.js`, `services/emailOutboxService.js`, `repositories/emailOutboxRepository.js`, `workers/emailWorker.js` | `workers/emailWorker.js` exports `processEmailOutbox` and `createSmtpTransport` unchanged |
| `modules/ticketWorkflow/*` | Draft 5-state workflow proposal modules | Retained in `modules/ticketWorkflow/*` | Preserved untouched for existing unit/integration tests |

---

## 2. External Test & Script Import Preservation

Every existing import used by `server/tests/**` and `server/scripts/**` is preserved:

- `../../src/app.js`
- `../../src/config/index.js`
- `../../src/db/index.js`
- `../../src/db/sessionStore.js`
- `../../src/db/targetPolicy.js`
- `../../src/middleware/csrf.js`
- `../../src/modules/system/systemRoutes.js` (`createSystemRouter`)
- `../../src/modules/notificationService.js` (`createNotifications`)
- `../../src/modules/ticketPolicy.js` (`classifyPriority`, `normalizePhrase`, `calculateDeadlines`, `assertStatusTransition`)
- `../../src/modules/ticketListQuery.js` (`ticketListOptions`, `filterTicketList`, `sortTicketList`, `scopeTicketList`)
- `../../src/modules/routing/routingPolicy.js` (`chooseAgent`, `decideUnit`, `routingDefaults`, `routingEnabled`, `hasRouting`, `routingError`)
- `../../src/modules/routing/routingService.js`
- `../../src/workers/slaWorker.js` (`runSlaCheck`, `startSlaWorker`)
- `../../src/workers/emailWorker.js` (`processEmailOutbox`, `createSmtpTransport`)
