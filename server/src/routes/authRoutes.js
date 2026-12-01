import { Router } from 'express';
import {
  getCurrentUser,
  handleGoogleCallback,
  logoutUser,
  redirectToGoogleLogin,
} from '../controllers/authController.js';
import { verifyCsrf } from '../middleware/csrf.js';

const router = Router();

router.get('/google', redirectToGoogleLogin);
router.get('/google/callback', handleGoogleCallback);
router.get('/me', getCurrentUser);
router.post('/logout', verifyCsrf, logoutUser);

export default router;
