import { Router } from 'express';
import {
  getPublicProjectBySlug,
  listPublicProjects,
  recordPublishedProjectView,
} from '../controllers/projectController.js';
import { publicProjectViewRateLimiter } from '../middleware/publicViewRateLimiters.js';

const router = Router();

router.get('/', listPublicProjects);
router.post('/:slug/view', publicProjectViewRateLimiter, recordPublishedProjectView);
router.get('/:slug', getPublicProjectBySlug);

export default router;
