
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

import {
  errorHandler,
  notFoundHandler
} from './middleware/errorHandler.js';

import { getAllowedOrigins } from './config/origins.js';

const app = express();

// Trust proxy configuration
app.set('trust proxy', false);

// Allowed frontend origins
const allowedOrigins = getAllowedOrigins();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, false);
        return;
      }

      if (allowedOrigins.has(origin.replace(/\/+$/, ''))) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
  })
);

// Body parser
app.use(express.json({ limit: '80kb' }));

// Cookie parser
app.use(cookieParser());

// Root route
app.get('/', (_request, response) => {
  response.status(200).json({
    success: true,
    message: 'Portfolio Backend API is running successfully.',
  });
});

// Health check route
app.get('/api/health', (_request, response) => {
  response.status(200).json({
    success: true,
    message: 'Backend is running',
    timestamp: new Date().toISOString(),
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/skills', skillRoutes);
app.use('/api/github', githubRoutes);
app.use('/api/analytics', publicAnalyticsRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler
app.use(notFoundHandler);

// Global error handler
app.use(errorHandler);

export default app;
