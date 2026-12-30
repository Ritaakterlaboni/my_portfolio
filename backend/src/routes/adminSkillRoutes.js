import { Router } from 'express';
import {
  createSkill,
  deleteSkill,
  getAdminSkill,
  listAdminSkills,
  updateSkill,
} from '../controllers/skillController.js';
import csrfProtection from '../middleware/csrfProtection.js';

const router = Router();
router.get('/', listAdminSkills);
router.get('/:id', getAdminSkill);
router.post('/', csrfProtection, createSkill);
router.patch('/:id', csrfProtection, updateSkill);
router.delete('/:id', csrfProtection, deleteSkill);

export default router;
