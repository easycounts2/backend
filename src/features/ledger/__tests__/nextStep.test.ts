import type { BalanceRow, Expense } from '@/features/expenses/types';

import { nextStep } from '../nextStep';

const row = (member_id: string, net_cents: number): BalanceRow => ({
  member_id,
  net_cents,
  paid_cents: 0,
  owed_cents: 0,
  settled_cents: 0,
});
const expense = (id: string, status: Expense['status'], waiting: string[] = []) =>
  ({ id, status, approvals: waiting.map((member_id) => ({ member_id, decision: null })) }) as unknown as Expense;
const even = [row('yo', 0), row('ana', 0)];
const debt = [row('yo', -500), row('ana', 500)];

describe('nextStep', () => {
  it('sin gastos (o solo rechazados) no celebra nada', () => {
    expect(nextStep([], even, 'yo').kind).toBe('empty');
    expect(nextStep([expense('a', 'rejected')], even, 'yo').kind).toBe('empty');
  });
  it('decidir va antes que pagar y cuenta los demás pendientes', () => {
    const list = [expense('a', 'pending', ['yo']), expense('b', 'pending', ['yo']), expense('c', 'pending', ['ana'])];
    expect(nextStep(list, debt, 'yo')).toMatchObject({ kind: 'decide', expense: { id: 'a' }, more: 1 });
  });
  it('propone tu pago exacto, lo hagas o lo recibas', () => {
    const list = [expense('a', 'accepted')];
    expect(nextStep(list, debt, 'yo')).toEqual({ kind: 'settle', from: 'yo', to: 'ana', cents: 500, iPay: true });
    expect(nextStep(list, debt, 'ana')).toMatchObject({ iPay: false, cents: 500 });
  });
  it('«al día» solo si nadie debe nada y nada espera', () => {
    expect(nextStep([expense('a', 'accepted')], even, 'yo').kind).toBe('square');
    expect(nextStep([expense('a', 'pending', ['ana'])], even, 'yo').kind).toBe('waiting');
    expect(nextStep([expense('a', 'disputed')], even, 'yo').kind).toBe('waiting');
    expect(nextStep([expense('a', 'accepted')], debt, 'otra').kind).toBe('others');
  });
});
