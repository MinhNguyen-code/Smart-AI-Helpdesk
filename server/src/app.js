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

const app = express();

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

// Global rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: config.isProduction ? 200 : 2000,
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

app.use('/api/v1/auth', authLimiter);
app.use('/api/', apiLimiter);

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
app.get('/api/v1/auth/csrf', csrfToken);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1', verifyCsrf, ticketRoutes);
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
