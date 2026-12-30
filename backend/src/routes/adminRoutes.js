import { Router } from 'express';
import authenticateAccessToken from '../middleware/authenticateAccessToken.js';
import requireAdmin from '../middleware/requireAdmin.js';
import adminMessageRoutes from './adminMessageRoutes.js';
import adminProjectRoutes from './adminProjectRoutes.js';
import adminBlogRoutes from './adminBlogRoutes.js';
import adminSkillRoutes from './adminSkillRoutes.js';
import adminAnalyticsRoutes from './adminAnalyticsRoutes.js';

const router = Router();

router.use(authenticateAccessToken, requireAdmin);
router.use('/analytics', adminAnalyticsRoutes);
router.use('/messages', adminMessageRoutes);
router.use('/projects', adminProjectRoutes);
router.use('/blog', adminBlogRoutes);
router.use('/skills', adminSkillRoutes);

export default router;
