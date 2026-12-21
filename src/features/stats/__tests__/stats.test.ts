import type { Expense } from '@/features/expenses/types';

import { monthlyTrend, monthStats, percents, shareableSummary } from '../stats';

const ex = (over: Partial<Expense>): Expense =>
  ({
    id: Math.random().toString(36),
    group_id: 'g',
    description: 'x',
    category: 'supermercado',
    amount_cents: 1000,
    currency: 'EUR',
    split: 'equal',
    status: 'accepted',
    is_extraordinary: false,
    spent_at: '2026-12-05',
    note: null,
    version: 1,
    created_by: null,
    created_at: '2026-12-05T10:00:00Z',
    preapproval_id: null,
    receipt_path: null,
    approval_mode: null,
    decide_by: null,
    doc_due: null,
    disputed_by: null,
    payers: [{ member_id: 'a', amount_cents: over.amount_cents ?? 1000 }],
    shares: [],
    approvals: [],
    messages: [],
    ...over,
  }) as unknown as Expense;

describe('estadísticas', () => {
  it('los porcentajes suman exactamente 100', () => {
    expect(percents([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percents([8420, 9000, 3999]).reduce((a, b) => a + b)).toBe(100);
    expect(percents([0, 0])).toEqual([0, 0]);
  });

  it('solo cuentan los aceptados; los pendientes van aparte', () => {
    const s = monthStats(
      [
        ex({ amount_cents: 8420, category: 'restaurantes' }),
        ex({ amount_cents: 9000 }),
        ex({ amount_cents: 4500, status: 'pending' }),
        ex({ amount_cents: 700, status: 'rejected' }),
        ex({ amount_cents: 5000, spent_at: '2026-11-30' }),
      ],
      '2026-12-01',
    );
    expect(s.count).toBe(2);
    expect(s.totalCents).toBe(17420);
    expect(s.pendingCount).toBe(1);
    expect(s.byCategory.map((c) => c.category)).toEqual(['supermercado', 'restaurantes']);
    expect(s.paidBy).toEqual({ a: 17420 });
  });

  it('categorías desconocidas cuentan como otros', () => {
    expect(monthStats([ex({ category: null })], '2026-12-01').byCategory[0].category).toBe('otros');
  });

  it('tendencia de 6 meses en orden y cruzando el año', () => {
    const tr = monthlyTrend([ex({ spent_at: '2027-01-02' }), ex({ spent_at: '2026-09-10' })], '2027-01-01');
    expect(tr.map((m) => m.month)).toEqual([
      '2026-08-01',
      '2026-09-01',
      '2026-10-01',
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
    ]);
    expect(tr.map((m) => m.cents)).toEqual([0, 1000, 0, 0, 0, 1000]);
  });

  it('el resumen para compartir no lleva importes ni personas', () => {
    const sum = shareableSummary(monthStats([ex({}), ex({ category: 'casa' })], '2026-12-01'), true);
    const json = JSON.stringify(sum);
    expect(json).not.toMatch(/cents|member|amount|description/);
    expect(sum.top).toHaveLength(2);
  });
});
