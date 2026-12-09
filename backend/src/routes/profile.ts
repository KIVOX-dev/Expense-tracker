import { Router } from 'express';
import { z } from 'zod';
import { AuditLog, Budget, Goal, User, Wallet } from '../models';
import { HttpError } from '../services/ledger';

export const profileRouter = Router();

profileRouter.get('/', async (req, res) => {
  const u = await User.findById(req.userId).select('email name timezone settings').lean();
  if (!u) throw new HttpError(404, 'user not found');
  res.json({ email: u.email, name: u.name, timezone: u.timezone, settings: u.settings || {} });
});

const onboarding = z.object({
  skip: z.boolean().optional(),
  profile: z.object({
    name: z.string().trim().max(60).optional(),
    occupation: z.enum(['salaried', 'student', 'business', 'freelancer', 'homemaker', 'other']).optional(),
    incomeRange: z.enum(['none', 'lt15k', '15-30k', '30-50k', '50k-1l', 'gt1l']).optional(),
    salaryDay: z.enum(['1', '5', '7', '10', '15', 'last', 'varies']).optional(),
    paymentMethods: z.array(z.string().max(30)).max(10).optional(),
    favouriteCategories: z.array(z.string().max(40)).max(12).optional(),
    theme: z.enum(['light', 'dark']).optional(),
  }).default({}),
  wallets: z.array(z.object({
    id: z.string(), name: z.string().trim().min(1).max(40).optional(), bankName: z.string().trim().max(40).optional(),
    active: z.boolean(), openingBalancePaise: z.number().int().optional(),
    linkedWalletId: z.string().nullable().optional(), // UPI app -> the bank account it spends from
  })).max(30).default([]),
  monthlyBudgetPaise: z.number().int().positive().optional(),
  goal: z.object({ name: z.string().trim().min(1).max(60), targetPaise: z.number().int().positive() }).optional(),
});

/** Applies the first-run setup in one request: profile, wallets, budget and first goal. */
profileRouter.post('/onboarding', async (req, res) => {
  const b = onboarding.parse(req.body);
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(404, 'user not found');
  const settings = { ...(user.settings || {}), onboardedAt: new Date().toISOString() } as Record<string, unknown>;
  if (!b.skip) {
    const { name, ...rest } = b.profile;
    if (name) user.name = name;
    Object.assign(settings, rest);

    const ids = b.wallets.map((w) => w.id);
    const owned = await Wallet.find({ _id: { $in: ids }, userId: req.userId });
    if (owned.length !== new Set(ids).size) throw new HttpError(400, 'wallet not found');
    // a link must point to another wallet in this request that is not itself linked
    for (const w of b.wallets) {
      if (!w.linkedWalletId) continue;
      const t = b.wallets.find((x) => x.id === w.linkedWalletId);
      if (!t || t.id === w.id || t.linkedWalletId) throw new HttpError(400, 'invalid wallet link');
    }
    for (const w of b.wallets) {
      const doc = owned.find((o) => String(o._id) === w.id)!;
      const before = doc.toObject();
      doc.set({ active: w.active, ...(w.name && { name: w.name }), ...(w.bankName !== undefined && { bankName: w.bankName || undefined }),
        ...(w.openingBalancePaise !== undefined && { openingBalancePaise: w.openingBalancePaise }) });
      if (w.linkedWalletId !== undefined) doc.set('linkedWalletId', w.linkedWalletId || undefined);
      if (doc.isModified()) {
        await doc.save();
        await AuditLog.create({ userId: req.userId, entity: 'Wallet', entityId: doc._id, action: 'onboarding', before, after: doc.toObject() });
      }
    }
    if (b.monthlyBudgetPaise) {
      await Budget.findOneAndUpdate({ userId: req.userId, period: 'monthly', category: { $in: [null, ''] } },
        { userId: req.userId, period: 'monthly', amountPaise: b.monthlyBudgetPaise }, { upsert: true });
    }
    if (b.goal) await Goal.create({ userId: req.userId, ...b.goal });
  }
  user.settings = settings; user.markModified('settings');
  await user.save();
  res.json({ ok: true, settings });
});
