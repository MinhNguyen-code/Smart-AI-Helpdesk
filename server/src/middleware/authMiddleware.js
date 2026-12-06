import { fail } from '../errors/AppError.js';
import { findActiveUserById } from '../repositories/userRepository.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Authentication and Role-Based Access Control (RBAC) middleware.
 */
export function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({
      error: {
        message: 'Authentication required. Please sign in.',
        code: 'UNAUTHENTICATED',
        statusCode: 401,
      },
      timestamp: new Date().toISOString(),
    });
  }
  next();
}

/**
 * Require specific user role(s) based on session state.
 * @param {...string} allowedRoles - Array of allowed roles ('ADMIN', 'IT_AGENT', 'END_USER')
 */
export function requireRole(...allowedRoles) {
  return asyncHandler(async (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({
        error: {
          message: 'Authentication required.',
          code: 'UNAUTHENTICATED',
          statusCode: 401,
        },
        timestamp: new Date().toISOString(),
      });
    }

    const current = req.user || await findActiveUserById(req.session.user.id);
    if (!current) fail(401, 'Account inactive');
    const userRole = current.role;
    req.user = current;
    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        error: {
          message: `Access denied. Requires one of roles: ${allowedRoles.join(', ')}.`,
          code: 'FORBIDDEN',
          statusCode: 403,
        },
        timestamp: new Date().toISOString(),
      });
    }

    next();
  });
}

/**
 * Verifies against MySQL that the session user is currently active and attaches req.user.
 */
export const requireActiveUser = asyncHandler(async (req, res, next) => {
  const user = await findActiveUserById(req.session.user.id);
  if (!user) fail(401, 'Account inactive');
  req.user = user;
  req.notificationUserId = user.id;
  next();
});

/**
 * Verifies against MySQL that the session user is currently active and holds the ADMIN role.
 */
export const requireActiveAdmin = asyncHandler(async (req, res, next) => {
  const user = await findActiveUserById(req.session.user.id, ['id', 'role']);
  if (!user) fail(401, 'Account inactive');
  if (user.role !== 'ADMIN') fail(403, 'Admin role required');
  req.user = user;
  req.adminUserId = user.id;
  next();
});
