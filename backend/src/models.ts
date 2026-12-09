import mongoose, { Schema, Types } from 'mongoose';

const opts = { timestamps: true } as const;
const oid = (ref: string, required = false) => ({ type: Schema.Types.ObjectId, ref, required });

export const User = mongoose.model('User', new Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  name: String,
  passwordHash: { type: String, required: true },
  timezone: { type: String, default: 'Asia/Kolkata' },
  refreshTokens: [{ hash: String, deviceId: String, expiresAt: Date, replacedAt: Date }],
  settings: { type: Schema.Types.Mixed, default: {} },
}, opts));

export const Wallet = mongoose.model('Wallet', new Schema({
  userId: { ...oid('User', true), index: true },
  name: { type: String, required: true },
  type: { type: String, enum: ['cash', 'upi', 'bank', 'credit_card', 'other'], required: true },
  openingBalancePaise: { type: Number, default: 0, validate: Number.isInteger },
  nickname: String, bankName: String, upiId: String,
  linkedWalletId: oid('Wallet'), // a GPay/UPI handle is a view of a bank account, not an independent balance
  active: { type: Boolean, default: true },
}, opts));

export const Category = mongoose.model('Category', new Schema({
  userId: { ...oid('User', true), index: true },
  name: { type: String, required: true },
  kind: { type: String, enum: ['expense', 'income'], default: 'expense' },
  subcategories: [String],
  archived: { type: Boolean, default: false },
}, opts));

const txnSchema = new Schema({
  userId: { ...oid('User', true) },
  type: { type: String, enum: ['expense', 'income', 'transfer', 'adjustment'], required: true },
  amountPaise: { type: Number, required: true, validate: Number.isInteger }, // always positive (adjustment: signed)
  walletId: oid('Wallet', true),
  toWalletId: oid('Wallet'),
  category: String, subcategory: String, description: String, merchant: String, notes: String,
  tags: [String], paymentMethod: String,
  occurredAt: { type: Date, required: true }, // UTC instant
  localDate: { type: String, required: true }, // YYYY-MM-DD in timezone
  localTime: String, timezone: String,
  status: { type: String, enum: ['active', 'deleted'], default: 'active' },
  transferId: String, feeOfTransferId: oid('Transaction'), refundOf: oid('Transaction'),
  idempotencyKey: String,
  version: { type: Number, default: 1 },
  deletedAt: Date,
}, opts);
txnSchema.index({ userId: 1, status: 1, localDate: -1 });
txnSchema.index({ userId: 1, walletId: 1, occurredAt: -1 });
txnSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
txnSchema.index({ userId: 1, updatedAt: 1 });
export const Transaction = mongoose.model('Transaction', txnSchema);

// Authoritative ledger: wallet balance = opening balance + sum(non-voided deltas).
const ledgerSchema = new Schema({
  userId: { ...oid('User', true) },
  walletId: { ...oid('Wallet', true) },
  txnId: { ...oid('Transaction', true) },
  deltaPaise: { type: Number, required: true, validate: Number.isInteger },
  occurredAt: Date, localDate: String,
  voidedAt: Date, voidReason: String,
}, opts);
ledgerSchema.index({ userId: 1, walletId: 1, voidedAt: 1 });
ledgerSchema.index({ txnId: 1 });
export const LedgerEntry = mongoose.model('LedgerEntry', ledgerSchema);

export const AuditLog = mongoose.model('AuditLog', new Schema({
  userId: { ...oid('User', true), index: true },
  entity: String, entityId: Schema.Types.ObjectId, action: String,
  before: Schema.Types.Mixed, after: Schema.Types.Mixed,
}, opts));

export const Budget = mongoose.model('Budget', new Schema({
  userId: { ...oid('User', true), index: true },
  period: { type: String, enum: ['daily', 'weekly', 'monthly', 'yearly', 'custom'], required: true },
  category: String, // empty = overall
  amountPaise: { type: Number, required: true },
  startDate: String, endDate: String, // custom only
  alertThresholds: { type: [Number], default: [50, 75, 90, 100] },
}, opts));

export const Reconciliation = mongoose.model('Reconciliation', new Schema({
  userId: { ...oid('User', true), index: true },
  walletId: oid('Wallet', true),
  appBalancePaise: Number, actualBalancePaise: Number, differencePaise: Number,
  adjustmentTxnId: oid('Transaction'), note: String,
}, opts));

export const ImportedStatement = mongoose.model('ImportedStatement', new Schema({
  userId: { ...oid('User', true), index: true },
  walletId: oid('Wallet', true), filename: String,
  rows: Schema.Types.Mixed, summary: Schema.Types.Mixed,
}, opts));

export const DailyClosing = mongoose.model('DailyClosing', new Schema({
  userId: { ...oid('User', true) },
  walletId: oid('Wallet', true), date: { type: String, required: true },
  openingPaise: Number, incomePaise: Number, expensePaise: Number,
  transferInPaise: Number, transferOutPaise: Number, adjustmentPaise: Number,
  expectedClosingPaise: Number, actualClosingPaise: Number, differencePaise: Number,
}, opts).index({ userId: 1, walletId: 1, date: 1 }, { unique: true }));

export const AiUsage = mongoose.model('AiUsage', new Schema({
  userId: oid('User'), provider: String, model: String,
  ok: Boolean, status: Number, latencyMs: Number, error: String,
}, opts));

export type Id = Types.ObjectId;

export const Goal = mongoose.model('Goal', new Schema({
  userId: { ...oid('User', true), index: true },
  name: { type: String, required: true },
  targetPaise: { type: Number, required: true, validate: Number.isInteger },
  walletId: oid('Wallet'), // if set, progress = that wallet's ledger balance
  contributions: [{ amountPaise: Number, note: String, at: { type: Date, default: Date.now } }], // used when no wallet is linked
  deadline: String, // YYYY-MM-DD
  milestonesHit: { type: [Number], default: [] }, // 25/50/75/100 already celebrated
  archived: { type: Boolean, default: false },
}, opts));

/** One row per unlocked achievement; the unique index makes unlocking idempotent. */
export const Achievement = mongoose.model('Achievement', new Schema({
  userId: { ...oid('User', true) },
  key: { type: String, required: true },
  unlockedAt: { type: Date, default: Date.now },
}, opts).index({ userId: 1, key: 1 }, { unique: true }));

/** A browser/phone that agreed to receive push notifications. */
export const PushSub = mongoose.model('PushSub', new Schema({
  userId: { ...oid('User', true), index: true },
  endpoint: { type: String, required: true, unique: true },
  keys: { p256dh: String, auth: String },
  userAgent: String,
}, opts));
