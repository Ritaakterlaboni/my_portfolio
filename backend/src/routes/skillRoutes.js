import { Router } from 'express';
import { listPublicSkills } from '../controllers/skillController.js';

const router = Router();
router.get('/', listPublicSkills);

export default router;
