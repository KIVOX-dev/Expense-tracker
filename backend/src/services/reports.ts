import { Types } from 'mongoose';
import { Transaction } from '../models';

/** Aggregates by the transaction's own local date (not entry date). Transfers are excluded from income/expense. */
export async function summary(userId: Types.ObjectId, from: string, to: string) {
  const match = { userId, status: 'active', localDate: { $gte: from, $lte: to } };
  const [byType, byCategory, byWallet, byDay, byMonth] = await Promise.all([
    Transaction.aggregate([{ $match: match }, { $group: { _id: '$type', total: { $sum: '$amountPaise' }, count: { $sum: 1 } } }]),
    Transaction.aggregate([{ $match: { ...match, type: 'expense' } }, { $group: { _id: '$category', total: { $sum: '$amountPaise' }, count: { $sum: 1 } } }, { $sort: { total: -1 } }]),
    Transaction.aggregate([{ $match: { ...match, type: { $in: ['expense', 'income'] } } }, { $group: { _id: { w: '$walletId', t: '$type' }, total: { $sum: '$amountPaise' } } }]),
    Transaction.aggregate([{ $match: { ...match, type: { $in: ['expense', 'income'] } } }, { $group: { _id: { d: '$localDate', t: '$type' }, total: { $sum: '$amountPaise' } } }, { $sort: { '_id.d': 1 } }]),
    Transaction.aggregate([{ $match: { ...match, type: { $in: ['expense', 'income'] } } }, { $group: { _id: { m: { $substr: ['$localDate', 0, 7] }, t: '$type' }, total: { $sum: '$amountPaise' } } }, { $sort: { '_id.m': 1 } }]),
  ]);
  const tot = (t: string) => byType.find((x) => x._id === t)?.total || 0;
  const days: Record<string, { date: string; expensePaise: number; incomePaise: number }> = {};
  for (const x of byDay) { const d = (days[x._id.d] ||= { date: x._id.d, expensePaise: 0, incomePaise: 0 }); d[x._id.t === 'expense' ? 'expensePaise' : 'incomePaise'] = x.total; }
  const months: Record<string, { month: string; expensePaise: number; incomePaise: number }> = {};
  for (const x of byMonth) { const m = (months[x._id.m] ||= { month: x._id.m, expensePaise: 0, incomePaise: 0 }); m[x._id.t === 'expense' ? 'expensePaise' : 'incomePaise'] = x.total; }
  const dayList = Object.values(days);
  const top = [...dayList].sort((a, b) => b.expensePaise - a.expensePaise)[0];
  return {
    period: { from, to },
    expensePaise: tot('expense'), incomePaise: tot('income'), savingsPaise: tot('income') - tot('expense'),
    transferCount: byType.find((x) => x._id === 'transfer')?.count || 0,
    categories: byCategory.map((c) => ({ category: c._id || 'Uncategorized', totalPaise: c.total, count: c.count })),
    wallets: byWallet.map((w) => ({ walletId: w._id.w, type: w._id.t, totalPaise: w.total })),
    daily: dayList, monthly: Object.values(months),
    highestSpendingDay: top && top.expensePaise > 0 ? top : null,
    highestCategory: byCategory[0] ? { category: byCategory[0]._id, totalPaise: byCategory[0].total } : null,
  };
}
