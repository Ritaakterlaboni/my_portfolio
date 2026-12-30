import { Router } from 'express';
import {
  getPublicBlogPostBySlug,
  incrementPublicBlogView,
  listPublicBlogPosts,
} from '../controllers/blogController.js';
import { blogViewRateLimiter } from '../middleware/blogUploadRateLimiter.js';

const router = Router();

router.get('/', listPublicBlogPosts);
router.post('/:slug/view', blogViewRateLimiter, incrementPublicBlogView);
router.get('/:slug', getPublicBlogPostBySlug);

export default router;
