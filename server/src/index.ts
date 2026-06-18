// CUR Migration - Force restart 4
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import connectDB from './config/database';

// Import routes
import authRoutes from './routes/auth';
import accountRoutes from './routes/accounts';
import costRoutes from './routes/costs';
import recommendationRoutes from './routes/recommendations';
import chatRoutes from './routes/chat';
import kubernetesRoutes from './routes/kubernetes';
import adminRoutes from './routes/admin';
import { syncKnowledgeBaseIfNeeded } from './services/ai/knowledgeSyncService';
import { initScheduledTasks, getSchedulerStatus } from './services/scheduledTasks';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Security headers
app.use(helmet({
  contentSecurityPolicy: false, // Allow inline styles for glassmorphism UI
  crossOriginEmbedderPolicy: false, // Allow loading external resources
}));

// Middleware
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? (process.env.FRONTEND_URL || 'https://cloudoptix.vercel.app')
    : (process.env.FRONTEND_URL || 'http://localhost:3000'),
  credentials: true,
}));
app.use(express.json({ limit: '10mb' })); // Larger limit for GCP service account keys

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), scheduler: getSchedulerStatus() });
});

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,                   // 10 auth attempts per window (prevents brute-force)
  message: { error: 'Too many login attempts, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,                  // 200 requests per window
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,      // 1 minute
  max: 20,                   // 20 chat messages per minute
  message: { error: 'Chat rate limit reached. Please wait a moment.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const recommendationLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,  // 5 minutes
  max: 5,                    // 5 recommendation generations per 5 min
  message: { error: 'Recommendation generation rate limit reached. Please wait.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// API Routes (with rate limiting)
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/accounts', generalLimiter, accountRoutes);
app.use('/api/costs', generalLimiter, costRoutes);
app.use('/api/recommendations', recommendationLimiter, recommendationRoutes);
app.use('/api/chat', chatLimiter, chatRoutes);
app.use('/api/kubernetes', generalLimiter, kubernetesRoutes);
app.use('/api/admin', generalLimiter, adminRoutes);

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

// Start server
const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    app.listen(PORT, () => {
      console.log(`🚀 CloudOptix Server running on port ${PORT}`);
      console.log(`📊 API available at http://localhost:${PORT}/api`);

      // Sync knowledge base in background (don't block startup)
      syncKnowledgeBaseIfNeeded().then(result => {
        console.log(`📚 Knowledge base: ${result.action} (${result.docCount} docs)`);
      }).catch(err => {
        console.error('KB sync failed:', err);
      });

      // Initialize scheduled tasks (cron jobs)
      initScheduledTasks();
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

export default app;
