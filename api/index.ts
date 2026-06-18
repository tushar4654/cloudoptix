/**
 * Vercel Serverless Function — Express Backend
 * 
 * Wraps the entire Express app as a single Vercel serverless function.
 * All /api/* requests are handled by this function via vercel.json rewrites.
 */

import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

// Load env vars (Vercel sets these via dashboard, dotenv is fallback for local)
dotenv.config();

// Import routes from server
import authRoutes from '../server/src/routes/auth';
import accountRoutes from '../server/src/routes/accounts';
import costRoutes from '../server/src/routes/costs';
import recommendationRoutes from '../server/src/routes/recommendations';
import chatRoutes from '../server/src/routes/chat';
import kubernetesRoutes from '../server/src/routes/kubernetes';
import adminRoutes from '../server/src/routes/admin';
import connectDB from '../server/src/config/database';

const app = express();

// CORS — allow Vercel frontend domain
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));

// Rate limiters
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 200,
  message: { error: 'Too many requests' },
  standardHeaders: true, legacyHeaders: false,
});
const chatLimiter = rateLimit({
  windowMs: 60 * 1000, max: 20,
  message: { error: 'Chat rate limit reached' },
  standardHeaders: true, legacyHeaders: false,
});
const recLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, max: 10,
  message: { error: 'Recommendation rate limit reached' },
  standardHeaders: true, legacyHeaders: false,
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), runtime: 'vercel-serverless' });
});

// Routes
app.use('/api/auth', generalLimiter, authRoutes);
app.use('/api/accounts', generalLimiter, accountRoutes);
app.use('/api/costs', generalLimiter, costRoutes);
app.use('/api/recommendations', recLimiter, recommendationRoutes);
app.use('/api/chat', chatLimiter, chatRoutes);
app.use('/api/kubernetes', generalLimiter, kubernetesRoutes);
app.use('/api/admin', generalLimiter, adminRoutes);

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

// Ensure DB connection (cached across warm invocations)
let dbConnected = false;

async function ensureDbConnection() {
  if (!dbConnected) {
    await connectDB();
    dbConnected = true;
  }
}

// Wrap Express as a Vercel serverless handler
export default async function handler(req: any, res: any) {
  await ensureDbConnection();
  return app(req, res);
}
