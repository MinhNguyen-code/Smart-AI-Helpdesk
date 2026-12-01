import { db } from '../db/index.js';
import {
  createGoogleAuthorizationRedirect,
  verifyGoogleCallbackAndExtractClaims,
} from '../integrations/googleOidcClient.js';
import {
  findActiveUserByEmailForUpdate,
  findActiveUserById,
  updateUserById,
} from '../repositories/userRepository.js';

export async function initiateGoogleLogin() {
  return createGoogleAuthorizationRedirect();
}

export async function authenticateGoogleCallback(originalUrl, pendingOidcSession, database = db) {
  const claims = await verifyGoogleCallbackAndExtractClaims(originalUrl, pendingOidcSession);
  return database.transaction(async trx => {
    const approved = await findActiveUserByEmailForUpdate(claims.email.toLowerCase().trim(), trx);
    if (!approved || (approved.google_sub && approved.google_sub !== claims.sub)) {
      throw new Error('Account not approved');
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
}

export async function getAuthenticatedSessionUser(sessionUser, database = db) {
  if (!sessionUser?.id) return null;
  return findActiveUserById(sessionUser.id, ['id', 'full_name', 'role'], database);
}
