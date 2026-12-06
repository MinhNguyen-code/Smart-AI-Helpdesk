import { promisify } from 'node:util';
import config from '../config/index.js';
import { getOwnAccessRequest } from '../services/accessRequestService.js';
import {
  authenticateGoogleCallback,
  getAuthenticatedSessionUser,
  initiateGoogleLogin,
} from '../services/authService.js';

export async function redirectToGoogleLogin(req, res, next) {
  try {
    const { oidcSession, redirectUrl } = await initiateGoogleLogin();
    req.session.oidc = oidcSession;
    await promisify(req.session.save.bind(req.session))();
    res.redirect(redirectUrl);
  } catch (error) {
    next(error);
  }
}

export async function handleGoogleCallback(req, res) {
  try {
    const pending = req.session.oidc;
    delete req.session.oidc;
    await promisify(req.session.save.bind(req.session))();
    const user = await authenticateGoogleCallback(req.originalUrl, pending);
    await promisify(req.session.regenerate.bind(req.session))();
    if (user.pendingAccess) {
      req.session.onboarding = { requestId: user.requestId };
      await promisify(req.session.save.bind(req.session))();
      return res.redirect(`${config.clientUrl}/access/pending`);
    }
    req.session.user = { id: user.id, role: user.role };
    await promisify(req.session.save.bind(req.session))();
    res.redirect(config.clientUrl);
  } catch (error) {
    const code = /^[A-Z0-9_]{1,64}$/.test(error?.code || '') ? error.code : 'LOGIN_REJECTED';
    console.warn(JSON.stringify({ event: 'google_login_rejected', code,
      ...(code === 'ACCOUNT_NOT_APPROVED' ? error.accountDiagnostics : {}),
    }));
    res.status(401).json({
      error: {
        code: 'LOGIN_REJECTED',
        message: 'Đăng nhập bị từ chối hoặc tài khoản chưa được phê duyệt',
      },
    });
  }
}

export async function getAccessStatus(req, res, next) {
  try { res.json(await getOwnAccessRequest(req.session.onboarding)); }
  catch (error) { next(error); }
}

export async function getCurrentUser(req, res, next) {
  try {
    const user = await getAuthenticatedSessionUser(req.session.user);
    res
      .status(user ? 200 : 401)
      .json(user ? { user } : { error: { message: 'Authentication required' } });
  } catch (error) {
    next(error);
  }
}

export function logoutUser(req, res, next) {
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie(config.session.name, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProduction,
    });
    res.status(204).end();
  });
}
