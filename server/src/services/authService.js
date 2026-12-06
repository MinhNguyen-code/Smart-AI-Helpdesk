import { db } from '../db/index.js';
import { requestAccountAccess } from './accessRequestService.js';
import {
  createGoogleAuthorizationRedirect,
  verifyGoogleCallbackAndExtractClaims,
} from '../integrations/googleOidcClient.js';
import {
  findActiveUserByEmailForUpdate,
  findUserByEmail,
  findUserByGoogleSubForUpdate,
  findActiveUserById,
  updateUserById,
} from '../repositories/userRepository.js';

export async function initiateGoogleLogin() {
  return createGoogleAuthorizationRedirect();
}

export async function authenticateGoogleCallback(originalUrl, pendingOidcSession, database = db) {
  const claims = await verifyGoogleCallbackAndExtractClaims(originalUrl, pendingOidcSession);
  return authorizeVerifiedGoogleIdentity(claims, database);
}
export async function authorizeVerifiedGoogleIdentity(claims, database = db) {
  if (claims?.email_verified !== true || typeof claims.email !== 'string' || !claims.sub) {
    throw Object.assign(new Error('Unverified identity'), { code: 'IDENTITY_NOT_VERIFIED' });
  }
  const result = await database.transaction(async trx => {
    const email = claims.email.toLowerCase().trim();
    const bound = await findUserByGoogleSubForUpdate(claims.sub, trx);
    if (bound && !bound.is_active) throw Object.assign(new Error('Account inactive'), { code: 'ACCOUNT_INACTIVE' });
    const approved = bound || await findActiveUserByEmailForUpdate(email, trx);
    if (!approved) {
      if (await findUserByEmail(email, trx)) throw Object.assign(new Error('Account inactive'), { code: 'ACCOUNT_INACTIVE' });
      return null;
    }
    if (!approved || (approved.google_sub && approved.google_sub !== claims.sub)) {
      throw Object.assign(new Error('Account not approved'), {
        code: 'ACCOUNT_NOT_APPROVED',
        accountDiagnostics: {
          reason: approved ? 'SUBJECT_MISMATCH' : 'EMAIL_NOT_ALLOWLISTED',
        },
      });
    }
    const fullName = typeof claims.name === 'string' ? claims.name.trim().slice(0, 255) : '';
    await updateUserById(
      approved.id,
      {
        google_sub: claims.sub,
        ...(fullName ? { full_name: fullName } : {}),
      },
      trx
    );
    return approved;
  });
  return result || requestAccountAccess(claims, database);
}

export async function getAuthenticatedSessionUser(sessionUser, database = db) {
  if (!sessionUser?.id) return null;
  return findActiveUserById(sessionUser.id, ['id', 'email', 'full_name', 'role'], database);
}
