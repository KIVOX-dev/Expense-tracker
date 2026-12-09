import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'crypto';
import { z } from 'zod';
import { config } from '../config';
import { Category, User, Wallet } from '../models';
import { HttpError } from '../services/ledger';
import { auth } from '../middleware';
import { DEFAULT_CATEGORIES, DEFAULT_WALLETS } from '../services/defaults';

export const authRouter = Router();
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const creds = z.object({ email: z.string().email(), password: z.string().min(8), name: z.string().optional(), deviceId: z.string().optional() });

async function issue(user: any, deviceId = 'web') {
  const accessToken = jwt.sign({ sub: String(user._id) }, config.accessSecret, { expiresIn: '15m' });
  const refreshToken = randomBytes(48).toString('hex');
  user.refreshTokens = (user.refreshTokens || []).filter((t: any) => t.expiresAt > new Date() && t.deviceId !== deviceId);
  user.refreshTokens.push({ hash: sha(refreshToken), deviceId, expiresAt: new Date(Date.now() + 30 * 864e5) });
  await user.save();
  return { accessToken, refreshToken };
}

authRouter.post('/register', async (req, res) => {
  const b = creds.parse(req.body);
  if (await User.exists({ email: b.email.toLowerCase() })) throw new HttpError(409, 'email already registered');
  const user = await User.create({ email: b.email, name: b.name, passwordHash: await bcrypt.hash(b.password, 12), timezone: config.timezone });
  await Wallet.insertMany(DEFAULT_WALLETS.map((w) => ({ ...w, userId: user._id })));
  await Category.insertMany(DEFAULT_CATEGORIES.map((c) => ({ ...c, userId: user._id })));
  res.status(201).json({ user: { id: user._id, email: user.email }, ...(await issue(user, b.deviceId)) });
});

authRouter.post('/login', async (req, res) => {
  const b = creds.pick({ email: true, password: true, deviceId: true }).parse(req.body);
  const user = await User.findOne({ email: b.email.toLowerCase() });
  if (!user || !(await bcrypt.compare(b.password, user.passwordHash))) throw new HttpError(401, 'invalid credentials');
  res.json({ user: { id: user._id, email: user.email }, ...(await issue(user, b.deviceId)) });
});

authRouter.post('/refresh', async (req, res) => {
  const { refreshToken, deviceId } = z.object({ refreshToken: z.string(), deviceId: z.string().optional() }).parse(req.body);
  const user = await User.findOne({ 'refreshTokens.hash': sha(refreshToken) });
  const t = user?.refreshTokens.find((x) => x.hash === sha(refreshToken));
  if (!user || !t || t.expiresAt! < new Date()) throw new HttpError(401, 'invalid refresh token');
  res.json(await issue(user, t.deviceId || deviceId)); // rotation: old token replaced
});

authRouter.post('/logout', auth, async (req, res) => {
  const { refreshToken } = z.object({ refreshToken: z.string().optional() }).parse(req.body || {});
  const user = await User.findById(req.userId);
  if (user) {
    user.refreshTokens = refreshToken ? user.refreshTokens.filter((t) => t.hash !== sha(refreshToken)) : ([] as any);
    await user.save();
  }
  res.json({ ok: true });
});
