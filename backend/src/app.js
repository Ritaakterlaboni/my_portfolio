import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import authRoutes from './routes/authRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import blogRoutes from './routes/blogRoutes.js';
import skillRoutes from './routes/skillRoutes.js';
import githubRoutes from './routes/githubRoutes.js';
import publicAnalyticsRoutes from './routes/publicAnalyticsRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { getAllowedOrigins } from './config/origins.js';

const app = express();

// Render's public path includes Cloudflare and Render ingress. Keep Express
// from trusting caller-controlled X-Forwarded-* chains; auth limits use the
// validated public-edge CF-Connecting-IP header instead.
app.set('trust proxy', false);

const allowedOrigins = getAllowedOrigins();

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (origin && allowedOrigins.has(origin.replace(/\/+$/, ''))) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '80kb' }));
app.use(cookieParser());

app.get('/api/health', (_request, response) => {
  response.status(200).json({
    success: true,
    message: 'Backend is running',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/skills', skillRoutes);
app.use('/api/github', githubRoutes);
app.use('/api/analytics', publicAnalyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
