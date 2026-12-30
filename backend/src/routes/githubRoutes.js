import { Router } from 'express';
import { getPublicGitHubProfile, getPublicGitHubRepositories } from '../controllers/githubController.js';

const router = Router();
router.get('/profile', getPublicGitHubProfile);
router.get('/repositories', getPublicGitHubRepositories);

export default router;
