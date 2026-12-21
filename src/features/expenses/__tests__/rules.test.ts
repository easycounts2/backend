import {
  canManageExpense,
  formatDateEs,
  maxSettlement,
  needsMyDecision,
  parseDateEs,
  suggestedTransfers,
} from '../rules';
import type { BalanceRow, Expense } from '../types';

const row = (member_id: string, net_cents: number): BalanceRow => ({
  member_id,
  net_cents,
  paid_cents: 0,
  owed_cents: 0,
  settled_cents: 0,
});

describe('saldos y pagos', () => {
  const balances = [row('ana', -2675), row('bruno', 2675)];

  it('criterio 3: el pago máximo de Ana a Bruno es exactamente 26,75 €', () => {
    expect(maxSettlement(balances, 'ana', 'bruno')).toBe(2675);
    expect(maxSettlement(balances, 'bruno', 'ana')).toBe(0);
    expect(maxSettlement(balances, 'ana', 'ana')).toBe(0);
  });

  it('propone el mínimo de pagos', () => {
    expect(suggestedTransfers([row('a', 5613), row('b', -2807), row('c', -2806)])).toEqual([
      { from: 'b', to: 'a', amount: 2807 },
      { from: 'c', to: 'a', amount: 2806 },
    ]);
    expect(suggestedTransfers([row('a', 0), row('b', 0)])).toEqual([]);
  });
});

describe('aprobaciones y permisos', () => {
  const e = {
    created_by: 'u-ana',
    approvals: [
      { member_id: 'm-bruno', decision: null, reason: null, decided_at: null },
      { member_id: 'm-carla', decision: 'accepted', reason: null, decided_at: '2026-12-21' },
    ],
  } as unknown as Expense;

  it('sabe a quién le toca decidir', () => {
    expect(needsMyDecision(e, 'm-bruno')).toBe(true);
    expect(needsMyDecision(e, 'm-carla')).toBe(false);
    expect(needsMyDecision(e, null)).toBe(false);
  });

  it('solo quien lo apuntó o un admin lo gestiona; nunca un observador', () => {
    expect(canManageExpense(e, 'u-ana', 'member')).toBe(true);
    expect(canManageExpense(e, 'u-bruno', 'member')).toBe(false);
    expect(canManageExpense(e, 'u-bruno', 'admin')).toBe(true);
    expect(canManageExpense(e, 'u-ana', 'observer')).toBe(false);
  });
});

describe('fechas', () => {
  const today = new Date(2026, 11, 21);
  it('parseDateEs', () => {
    expect(parseDateEs('21/12/2026', today)).toBe('2026-12-21');
    expect(parseDateEs('1-2-2026', today)).toBe('2026-02-01');
    expect(parseDateEs('31/02/2026', today)).toBeNull();
    expect(parseDateEs('22/12/2026', today)).toBeNull();
    expect(parseDateEs('ayer', today)).toBeNull();
    // Las reglas recurrentes pueden empezar en el futuro
    expect(parseDateEs('22/12/2026', today, { allowFuture: true })).toBe('2026-12-22');
    expect(parseDateEs('31/02/2027', today, { allowFuture: true })).toBeNull();
  });
  it('formatDateEs', () => {
    expect(formatDateEs('2026-12-21')).toBe('21/12/2026');
  });
});
