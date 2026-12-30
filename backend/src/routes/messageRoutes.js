import { Router } from 'express';
import { createMessage } from '../controllers/messageController.js';
import { contactRateLimiter } from '../middleware/messageRateLimiter.js';

const router = Router();

router.post('/', contactRateLimiter, createMessage);

export default router;
