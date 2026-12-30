import { Router } from 'express';
import {
  createProject,
  deleteProject,
  listAdminProjects,
  updateProject,
} from '../controllers/projectController.js';
import {
  cleanupStagedProjectUpload,
  createProjectUploadSignature,
  getProjectUploadCleanupStatus,
} from '../controllers/projectUploadController.js';
import csrfProtection from '../middleware/csrfProtection.js';
import { projectUploadSignatureRateLimiter } from '../middleware/projectUploadRateLimiter.js';

const router = Router();

router.get('/', listAdminProjects);
router.get('/upload-cleanup-status', getProjectUploadCleanupStatus);
router.post('/upload-signature', csrfProtection, projectUploadSignatureRateLimiter, createProjectUploadSignature);
router.post('/upload-cleanup', csrfProtection, cleanupStagedProjectUpload);
router.post('/', csrfProtection, createProject);
router.patch('/:id', csrfProtection, updateProject);
router.delete('/:id', csrfProtection, deleteProject);

export default router;
