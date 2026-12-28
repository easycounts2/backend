import type { BalanceRow, Expense, Settlement } from '@/features/expenses/types';

import { closingCount, lastMonthWithExpenses, yearsOf, yearStats } from '../year';

const gasto = (spent_at: string, cents = 1000, over: Partial<Expense> = {}) =>
  ({
    spent_at,
    status: 'accepted',
    category: 'casa',
    amount_cents: cents,
    payers: [{ member_id: 'ana', amount_cents: cents }],
    shares: [
      { member_id: 'ana', amount_cents: cents / 2 },
      { member_id: 'bruno', amount_cents: cents / 2 },
    ],
    ...over,
  }) as Expense;
const pago = (settled_on: string, amount_cents: number, voided_at: string | null = null) =>
  ({ settled_on, amount_cents, voided_at, from_member: 'bruno', to_member: 'ana' }) as Settlement;

describe('el año del grupo', () => {
  const expenses = [
    gasto('2025-12-30'),
    gasto('2026-01-10'),
    gasto('2026-02-28', 3000, { category: 'ocio' }),
    gasto('2026-03-01', 500, { status: 'pending' }),
    gasto('2026-12-05'),
  ];

  it('cuenta lo aceptado de ese año y sus categorías', () => {
    const y = yearStats(expenses, [], 2026, '2026-12-28');
    expect(y.count).toBe(3);
    expect(y.top).toEqual([
      { category: 'ocio', percent: 60 },
      { category: 'casa', percent: 40 },
    ]);
  });

  it('un mes acaba a cero solo si los pagos llegaron a tiempo y siguen valiendo', () => {
    // Enero se paga entero, con lo que venía de diciembre; febrero se paga ya en marzo.
    const at = (s: Settlement[], today = '2026-12-28') => yearStats(expenses, s, 2026, today).squareMonths;
    expect(at([pago('2026-01-31', 1000), pago('2026-03-01', 1500)])).toBe(1);
    expect(at([pago('2026-01-31', 1000), pago('2026-02-28', 1500)])).toBe(2);
    expect(at([pago('2026-01-31', 1000, '2026-02-01')])).toBe(0);
    // El mes en curso no ha acabado: no se cuenta.
    expect(at([pago('2026-01-31', 1000)], '2026-01-31')).toBe(0);
  });

  it('años y último mes con gastos', () => {
    expect(yearsOf(expenses)).toEqual([2026, 2025]);
    expect(lastMonthWithExpenses(expenses, '2026-12-01')).toBe('2026-02-01');
    expect(lastMonthWithExpenses(expenses, '2025-11-01')).toBe('2026-12-01');
    expect(lastMonthWithExpenses([], '2026-12-01')).toBeNull();
  });
});

describe('qué se dice al quedar al día', () => {
  const zero = [{ net_cents: 0 }, { net_cents: 0 }] as BalanceRow[];
  it('solo si es verdad para todo el grupo', () => {
    const e = [gasto('2026-12-01'), gasto('2026-12-02'), gasto('2026-11-02')];
    expect(closingCount(e, zero, '2026-12-28')).toBe(2);
    expect(closingCount(e, [{ net_cents: 5 }, { net_cents: -5 }] as BalanceRow[], '2026-12-28')).toBeNull();
    expect(closingCount([...e, gasto('2026-10-01', 100, { status: 'pending' })], zero, '2026-12-28')).toBeNull();
    expect(closingCount([], [], '2026-12-28')).toBeNull();
    expect(closingCount([gasto('2026-11-02')], zero, '2026-12-28')).toBeNull();
  });
});
