import { splitExpense } from '@/domain';

import { DEMO_EXPENSES, DEMO_MEMBERS, demoSummary } from '../data';

describe('demo sin registro', () => {
  it('los saldos suman cero', () => {
    const { balances } = demoSummary();
    expect(Object.values(balances).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('84,20 € entre 3 se reparte al céntimo', () => {
    const split = splitExpense(8420, { kind: 'equal', members: DEMO_MEMBERS });
    expect(Object.values(split).sort()).toEqual([2806, 2807, 2807]);
  });

  it('el gasto pendiente no cuenta', () => {
    const withoutPending = demoSummary(DEMO_EXPENSES.filter((e) => e.status === 'accepted'));
    expect(demoSummary().balances).toEqual(withoutPending.balances);
    expect(demoSummary().pendingTotal).toBe(4500);
  });

  it('los pagos sugeridos dejan a todos al día', () => {
    const { balances, transfers } = demoSummary();
    const after = { ...balances };
    for (const t of transfers) {
      after[t.from] += t.amount;
      after[t.to] -= t.amount;
    }
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
    expect(transfers.length).toBeLessThanOrEqual(DEMO_MEMBERS.length - 1);
  });
});
