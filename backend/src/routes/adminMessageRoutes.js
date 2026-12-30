import { Router } from 'express';
import {
  getAdminMessageStats,
  listAdminMessages,
  deleteAdminMessage,
  updateAdminMessageReadState,
} from '../controllers/adminMessageController.js';
import csrfProtection from '../middleware/csrfProtection.js';

const router = Router();

router.get('/', listAdminMessages);
router.get('/stats', getAdminMessageStats);
router.patch('/:id/read', csrfProtection, updateAdminMessageReadState);
router.delete('/:id', csrfProtection, deleteAdminMessage);

export default router;
