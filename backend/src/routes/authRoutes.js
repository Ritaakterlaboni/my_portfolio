import { Router } from 'express';
import {
  loginController,
  logoutController,
  meController,
  refreshController,
} from '../controllers/authController.js';
import authenticateAccessToken from '../middleware/authenticateAccessToken.js';
import csrfProtection from '../middleware/csrfProtection.js';
import requireAdmin from '../middleware/requireAdmin.js';
import { loginRateLimiter, refreshRateLimiter } from '../middleware/authRateLimiters.js';

const router = Router();

router.post('/login', loginRateLimiter, csrfProtection, loginController);
router.post('/logout', csrfProtection, logoutController);
router.post('/refresh', refreshRateLimiter, csrfProtection, refreshController);
router.get('/me', authenticateAccessToken, requireAdmin, meController);

export default router;
