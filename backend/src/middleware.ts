import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { ZodError } from 'zod';
import { config } from './config';
import { HttpError } from './services/ledger';

declare global { namespace Express { interface Request { userId: Types.ObjectId } } }

export function auth(req: Request, _res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) throw new HttpError(401, 'missing token');
  try {
    const p = jwt.verify(h.slice(7), config.accessSecret) as { sub: string };
    req.userId = new Types.ObjectId(p.sub);
    next();
  } catch { throw new HttpError(401, 'invalid or expired token'); }
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) return res.status(400).json({ error: 'validation', issues: err.issues });
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err?.name === 'CastError') return res.status(400).json({ error: 'invalid id' });
  if (err?.code === 11000) return res.status(409).json({ error: 'duplicate' });
  console.error(err);
  res.status(500).json({ error: 'internal error' });
}
