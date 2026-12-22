import { totalsByCurrency } from '@/features/ledger/totals';

import { groupExpenses } from '../groupExpenses';
import type { Expense } from '../types';

const e = (id: string, spent_at: string, pendingFor?: string) =>
  ({
    id,
    spent_at,
    status: pendingFor ? 'pending' : 'accepted',
    approvals: pendingFor ? [{ member_id: pendingFor, decision: null }] : [],
  }) as unknown as Expense;

const all = [e('a', '2026-11-30'), e('b', '2026-12-02', 'yo'), e('c', '2026-12-19'), e('d', '2026-12-01', 'otra')];
const shape = (x: ReturnType<typeof groupExpenses>) => x.map((b) => [b.key, b.expenses.map((y) => y.id)]);

describe('groupExpenses', () => {
  it('lo tuyo primero y después mes a mes, sin repetir ninguno', () => {
    expect(shape(groupExpenses(all, 'yo'))).toEqual([
      ['mine', ['b']],
      ['2026-12-01', ['c', 'd']],
      ['2026-11-01', ['a']],
    ]);
  });
  it('plegado es el principio de la lista entera', () => {
    expect(shape(groupExpenses(all, 'yo', 2))).toEqual([
      ['mine', ['b']],
      ['2026-12-01', ['c']],
    ]);
  });
});

describe('totalsByCurrency', () => {
  it('no compensa lo que te deben con lo que debes ni mezcla divisas', () => {
    expect(
      totalsByCurrency([
        { currency: 'EUR', net: 8820 },
        { currency: 'EUR', net: -9320 },
        { currency: 'USD', net: 100 },
        { currency: 'GBP', net: 0 },
      ]),
    ).toEqual([
      { currency: 'EUR', inFavor: 8820, toPay: 9320 },
      { currency: 'USD', inFavor: 100, toPay: 0 },
    ]);
  });
});
