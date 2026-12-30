import { netOf } from '@/features/expenses/rules';
import type { BalanceRow, Expense, Settlement } from '@/features/expenses/types';

import { allSquare, firstEntries, impactOf, meterOf, netTotals, paidUp, statement } from '../standing';

const row = (member_id: string, paid_cents: number, owed_cents: number, settled_cents = 0): BalanceRow => ({
  member_id,
  paid_cents,
  owed_cents,
  settled_cents,
  net_cents: paid_cents - owed_cents + settled_cents,
});
const spend = (id: string, spent_at: string, payer: string, shares: Record<string, number>, status = 'accepted') => {
  const total = Object.values(shares).reduce((a, b) => a + b, 0);
  return {
    id,
    spent_at,
    created_at: `${spent_at}T10:00:00Z`,
    status,
    amount_cents: total,
    payers: [{ member_id: payer, amount_cents: total }],
    shares: Object.entries(shares).map(([member_id, amount_cents]) => ({ member_id, amount_cents })),
    approvals: [],
  } as unknown as Expense;
};
const pay = (
  id: string,
  settled_on: string,
  from_member: string,
  to_member: string,
  amount_cents: number,
  off = false,
) =>
  ({
    id,
    settled_on,
    created_at: `${settled_on}T12:00:00Z`,
    from_member,
    to_member,
    amount_cents,
    voided_at: off ? 'x' : null,
  }) as unknown as Settlement;

describe('medidor: la diferencia entre las dos barras es siempre tu saldo', () => {
  it.each([
    row('a', 1000, 334),
    row('a', 0, 334),
    row('a', 1000, 334, -666),
    row('a', 0, 334, 334),
    row('a', 0, 334, -100),
    row('a', 100, 50, -700),
  ])('%o', (r) => {
    const m = meterOf(r)!;
    expect(m.put - m.due).toBe(r.net_cents);
    expect(Math.min(m.put, m.due)).toBeGreaterThanOrEqual(0);
  });
  it('al saldar, las dos quedan iguales; sin nada, no hay medidor', () => {
    expect(meterOf(row('a', 1000, 334, -666))).toEqual({ put: 334, due: 334 });
    expect(meterOf(row('a', 0, 0))).toBeNull();
    expect(meterOf(undefined)).toBeNull();
  });
});

describe('lo que me afecta', () => {
  const expenses = [
    spend('x', '2026-12-03', 'a', { a: 334, b: 333, c: 333 }),
    spend('sin-mi', '2026-12-04', 'b', { b: 500, c: 501 }),
    spend('y', '2026-11-20', 'b', { a: 1001, b: 1000 }),
    spend('espera', '2026-12-05', 'b', { a: 700, b: 700 }, 'pending'),
    spend('no', '2026-12-06', 'b', { a: 900, b: 900 }, 'rejected'),
  ];
  const payments = [pay('p', '2026-12-07', 'c', 'a', 100), pay('q', '2026-12-08', 'a', 'b', 50, true)];
  // a: 1000−334 −1001 −100 = −435
  const balances = [row('a', 1000, 1335, -100), row('b', 3002, 1833), row('c', 0, 834, 100)];

  it('cada gasto dice lo que mueve; lo pendiente, nada todavía; si no participo, null', () => {
    expect(expenses.map((e) => impactOf(e, 'a'))).toEqual([666, null, -1001, 0, 0]);
    expect(impactOf(expenses[0], undefined)).toBeNull();
  });
  it('las sumas de los meses dan justo mi saldo, céntimo a céntimo', () => {
    for (const mine of [true, false]) {
      const moved = statement(expenses, payments, 'a', mine).reduce((a, m) => a + m.moved, 0);
      expect(moved).toBe(netOf(balances, 'a'));
    }
  });
  it('en mi lista no sale lo que no me toca, lo rechazado ni los pagos anulados', () => {
    const ids = statement(expenses, payments, 'a', true).map((m) => [m.month, m.entries.map((e) => e.id)]);
    expect(ids).toEqual([
      ['2026-12-01', ['p', 'espera', 'x']],
      ['2026-11-01', ['y']],
    ]);
  });
  it('el total del mes solo cuenta lo aceptado y no cambia al recortar la lista', () => {
    const all = statement(expenses, payments, 'a', false);
    expect(all.map((m) => m.spent)).toEqual([2001, 2001]);
    const cut = firstEntries(all, 2);
    expect(cut.map((m) => [m.entries.length, m.spent])).toEqual([[2, 2001]]);
    expect(firstEntries(all, 6).map((m) => m.entries.length)).toEqual([5, 1]);
  });
});

describe('entre todos los grupos', () => {
  it('no mezcla divisas y guarda lo que va en cada dirección', () => {
    expect(
      netTotals([
        { currency: 'USD', net: 500 },
        { currency: 'EUR', net: 12450 },
        { currency: 'EUR', net: -2450 },
        { currency: 'GBP', net: 0 },
      ]),
    ).toEqual([
      { currency: 'EUR', net: 10000, inFavor: 12450, toPay: 2450 },
      { currency: 'USD', net: 500, inFavor: 500, toPay: 0 },
    ]);
  });
  it('han pagado quienes no tienen nada pendiente', () => {
    const b = [row('a', 1000, 334), row('b', 0, 333), row('c', 333, 333), row('d', 0, 333)];
    expect(paidUp(b, ['a', 'b', 'c', 'd'])).toEqual({ done: 2, of: 4 });
  });
  it('«en paz» solo si nadie debe nada y no queda nada por decidir', () => {
    const even = [row('a', 5, 5), row('b', 5, 5)];
    expect(allSquare(even, [])).toBe(true);
    expect(allSquare(even, [spend('e', '2026-12-01', 'a', { a: 1 }, 'disputed')])).toBe(false);
    expect(allSquare([row('a', 5, 0), row('b', 0, 5)], [])).toBe(false);
    expect(allSquare([], [])).toBe(false);
  });
});
