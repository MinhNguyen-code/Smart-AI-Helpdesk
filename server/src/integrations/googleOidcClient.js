import * as oidc from 'openid-client';
import config from '../config/index.js';
import { AppError } from '../errors/AppError.js';

let provider;

export async function getGoogleOidcConfiguration() {
  if (!config.google.clientId || !config.google.clientSecret) {
    throw new AppError(503, 'Google OAuth chưa được cấu hình');
  }
  provider ||= oidc
    .discovery(new URL('https://accounts.google.com'), config.google.clientId, config.google.clientSecret)
    .catch(error => {
      provider = undefined;
      throw error;
    });
  return provider;
}

export async function createGoogleAuthorizationRedirect() {
  const client = await getGoogleOidcConfiguration();
  const verifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const url = oidc.buildAuthorizationUrl(client, {
    redirect_uri: config.google.callbackUrl,
    scope: 'openid email profile',
    prompt: 'select_account',
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
    state,
    nonce,
  });
  return {
    oidcSession: { verifier, state, nonce, created: Date.now() },
    redirectUrl: url.href,
  };
}

export async function verifyGoogleCallbackAndExtractClaims(originalUrl, pending) {
  if (!pending || Date.now() - pending.created > 600000) {
    throw new Error('Expired login');
  }
  const callback = new URL(config.google.callbackUrl);
  callback.search = new URL(originalUrl, config.clientUrl).search;
  const tokens = await oidc.authorizationCodeGrant(await getGoogleOidcConfiguration(), callback, {
    pkceCodeVerifier: pending.verifier,
    expectedState: pending.state,
    expectedNonce: pending.nonce,
    idTokenExpected: true,
  });
  const claims = tokens.claims();
  if (claims?.email_verified !== true || typeof claims.email !== 'string' || !claims.sub) {
    throw new Error('Unverified identity');
  }
  return claims;
}
