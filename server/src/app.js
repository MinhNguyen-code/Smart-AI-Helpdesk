import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import session from 'express-session';
import rateLimit from 'express-rate-limit';
import config from './config/index.js';
import { DatabaseSessionStore } from './db/sessionStore.js';
import { csrfToken, verifyCsrf } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import authRoutes from './routes/authRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import routingRoutes from './routes/routingRoutes.js';
import ruleRoutes from './routes/ruleRoutes.js';
import systemRoutes from './routes/systemRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js';
import userRoutes from './routes/userRoutes.js';
import knowledgeRoutes from './routes/knowledgeRoutes.js';
import diagnosticRoutes from './routes/diagnosticRoutes.js';
import catalogRoutes from './routes/catalogRoutes.js';
import runbookRoutes from './routes/runbookRoutes.js';
import serviceStatusRoutes from './routes/serviceStatusRoutes.js';
import incidentRoutes from './routes/incidentRoutes.js';
import assetRoutes from './routes/assetRoutes.js';
import referenceRoutes from './routes/referenceRoutes.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import { privacyResponse } from './middleware/privacyResponse.js';

const app = express();
app.use(privacyResponse);

if (config.isProduction || process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

// Security HTTP headers
app.use(
  helmet({
    contentSecurityPolicy: config.isProduction ? undefined : false,
    crossOriginEmbedderPolicy: false,
  })
);

// CORS configuration for React client
app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
  })
);

// Request body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Monitoring probes must reflect service health even when an API client is rate-limited.
app.use('/api/v1', systemRoutes);

const isRead = req => ['GET', 'HEAD'].includes(req.method);
const getApiPath = req => req.path.toLowerCase().replace(/\/+$/, '');
const sessionReadPaths = new Set(['/v1/auth/me', '/v1/auth/csrf']);
const oauthPaths = new Set(['/v1/auth/google', '/v1/auth/google/callback']);
const isSessionRead = req => isRead(req) && sessionReadPaths.has(getApiPath(req));
const requestIdentity = req => req.session?.user?.id ? `user:${req.session.user.id}` : req.ip;
const readMax = req => config.isProduction ? (req.session?.user?.id ? 2400 : 200) : 4000;

// Exhausting the data quota must not prevent checking a session or opening Google sign-in.
const apiLimiter = rateLimit({
  skip: req => !isRead(req) || isSessionRead(req) || oauthPaths.has(getApiPath(req)),
  keyGenerator: requestIdentity,
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: readMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: 'Too many requests, please try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
      statusCode: 429,
    },
  },
});

const sessionReadLimiter = rateLimit({
  skip: req => !isSessionRead(req),
  keyGenerator: requestIdentity,
  windowMs: 15 * 60 * 1000,
  max: readMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Đã đạt giới hạn kiểm tra phiên. Vui lòng thử lại sau.', code: 'SESSION_RATE_LIMIT_EXCEEDED', statusCode: 429 } },
});

const writeLimiter = rateLimit({
  skip: req => ['GET', 'HEAD', 'OPTIONS'].includes(req.method),
  keyGenerator: req => req.session?.user?.id ? `user:${req.session.user.id}` : req.ip,
  windowMs: 15 * 60 * 1000,
  max: config.isProduction ? 180 : 1000,
  standardHeaders: true, legacyHeaders: false,
  message: { error: { message: 'Đã đạt hạn mức thao tác ghi. Vui lòng thử lại sau.', code: 'WRITE_RATE_LIMIT_EXCEEDED', statusCode: 429 } },
});
const uploadLimiter = rateLimit({
  keyGenerator: req => req.session?.user?.id ? `user:${req.session.user.id}` : req.ip,
  windowMs: 15 * 60 * 1000,
  max: config.isProduction ? 20 : 100,
  standardHeaders: true, legacyHeaders: false,
  message: { error: { message: 'Đã đạt hạn mức tải tệp. Vui lòng thử lại sau.', code: 'UPLOAD_RATE_LIMIT_EXCEEDED', statusCode: 429 } },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: config.isProduction ? 30 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: 'Too many authentication attempts, please try again later.',
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
      statusCode: 429,
    },
  },
});

// Polling session/CSRF reads must not consume the OAuth login attempt budget.
app.use(['/api/v1/auth/google', '/api/v1/auth/google/callback'], authLimiter);

// Session configuration
app.use(
  session({
    store: new DatabaseSessionStore(),
    name: config.session.name,
    secret: config.session.secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: config.isProduction, // true only on HTTPS
      sameSite: 'lax',
      maxAge: config.session.maxAge,
    },
  })
);

// Mount API routes
app.use('/api/', sessionReadLimiter);
app.use('/api/', apiLimiter);
app.use('/api/', writeLimiter);
app.use('/api/v1/tickets', (req, res, next) => req.method === 'POST' && /\/attachments\/?$/.test(req.path)
  ? uploadLimiter(req, res, next) : next());
app.get('/api/v1/auth/csrf', csrfToken);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1', verifyCsrf, ticketRoutes);
app.use('/api/v1', verifyCsrf, knowledgeRoutes);
app.use('/api/v1', verifyCsrf, diagnosticRoutes);
app.use('/api/v1', verifyCsrf, catalogRoutes);
app.use('/api/v1', verifyCsrf, runbookRoutes);
app.use('/api/v1', verifyCsrf, serviceStatusRoutes);
app.use('/api/v1', verifyCsrf, incidentRoutes);
app.use('/api/v1', verifyCsrf, assetRoutes);
app.use('/api/v1', referenceRoutes);
app.use('/api/v1', verifyCsrf, appointmentRoutes);
app.use('/api/v1', verifyCsrf, ruleRoutes);
app.use('/api/v1', verifyCsrf, notificationRoutes);
app.use('/api/v1', verifyCsrf, analyticsRoutes);
app.use('/api/v1', verifyCsrf, userRoutes);
app.use('/api/v1', verifyCsrf, routingRoutes);
app.use('/api/v1', verifyCsrf, chatRoutes);

// Fallback for root API probe
app.get('/api', (req, res) => {
  res.json({
    name: 'Smart IT Helpdesk API',
    version: '1.0.0',
    documentation: '/docs/API_SPEC.md',
    endpoints: {
      health: '/api/v1/health',
      ready: '/api/v1/ready',
    },
  });
});

// 404 Route Not Found
app.use(notFoundHandler);

// Centralized error handler
app.use(errorHandler);

export default app;
