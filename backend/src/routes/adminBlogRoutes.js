import { Router } from 'express';
import {
  createBlogPost,
  deleteBlogPost,
  getAdminBlogPost,
  listAdminBlogPosts,
  updateBlogPost,
} from '../controllers/blogController.js';
import {
  cleanupStagedBlogUpload,
  createBlogUploadSignature,
  getBlogUploadCleanupStatus,
} from '../controllers/blogUploadController.js';
import csrfProtection from '../middleware/csrfProtection.js';
import { blogUploadSignatureRateLimiter } from '../middleware/blogUploadRateLimiter.js';

const router = Router();

router.get('/', listAdminBlogPosts);
router.get('/upload-cleanup-status', getBlogUploadCleanupStatus);
router.post('/upload-signature', csrfProtection, blogUploadSignatureRateLimiter, createBlogUploadSignature);
router.post('/upload-cleanup', csrfProtection, cleanupStagedBlogUpload);
router.get('/:id', getAdminBlogPost);
router.post('/', csrfProtection, createBlogPost);
router.patch('/:id', csrfProtection, updateBlogPost);
router.delete('/:id', csrfProtection, deleteBlogPost);

export default router;
