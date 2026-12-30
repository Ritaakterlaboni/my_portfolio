import { Router } from 'express';
import { recordPublicPageView } from '../controllers/publicAnalyticsController.js';
import { publicPageViewRateLimiter } from '../middleware/publicViewRateLimiters.js';

const router = Router();

router.post('/page-view', publicPageViewRateLimiter, recordPublicPageView);

export default router;
