import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { auth, errorHandler } from './middleware';
import { authRouter } from './routes/auth';
import { allTxnRouter, txnRouter } from './routes/transactions';
import { walletsRouter } from './routes/wallets';
import { reportsRouter } from './routes/reports';
import { budgetsRouter } from './routes/budgets';
import { reconRouter } from './routes/reconciliation';
import { categoriesRouter, closingRouter } from './routes/misc';
import { aiRouter } from './routes/ai';
import { syncRouter } from './routes/sync';
import { achievementsRouter, goalsRouter } from './routes/goals';
import { profileRouter } from './routes/profile';
import { internalRouter, pushRouter } from './routes/push';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins.includes('*') ? true : config.corsOrigins }));
  app.use(express.json({ limit: '5mb' }));
  app.get('/health', (_req, res) => res.json({ ok: true }));
  if (process.env.NODE_ENV !== 'test') {
    app.use('/api/auth', rateLimit({ windowMs: 15 * 60_000, limit: 50 }));
    app.use('/api', rateLimit({ windowMs: 60_000, limit: 300 }));
  }
  app.use('/api/auth', authRouter);
  app.use('/api/internal', internalRouter); // secret-protected, for the scheduled reminder job
  const secured = express.Router();
  secured.use(auth);
  secured.use('/expenses', txnRouter('expense'));
  secured.use('/income', txnRouter('income'));
  secured.use('/transactions', allTxnRouter);
  secured.use('/wallets', walletsRouter);
  secured.use('/reports', reportsRouter);
  secured.use('/budgets', budgetsRouter);
  secured.use('/reconciliation', reconRouter);
  secured.use('/categories', categoriesRouter);
  secured.use('/closing', closingRouter);
  secured.use('/ai', aiRouter);
  secured.use('/sync', syncRouter);
  secured.use('/goals', goalsRouter);
  secured.use('/achievements', achievementsRouter);
  secured.use('/me', profileRouter);
  secured.use('/push', pushRouter);
  app.use('/api', secured);
  app.use(errorHandler);
  return app;
}
