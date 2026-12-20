import { computeBalances } from '../balances';
import { simplifyDebts } from '../settle';

describe('computeBalances', () => {
  it('piso compartido: un gasto pagado por Marta entre 3', () => {
    const b = computeBalances([
      {
        id: 'internet',
        amount: 3900,
        paidBy: { marta: 3900 },
        split: { kind: 'equal', members: ['yo', 'marta', 'javi'] },
      },
    ]);
    expect(b).toEqual({ marta: 2600, yo: -1300, javi: -1300 });
  });

  it('la suma de saldos es siempre 0', () => {
    const b = computeBalances([
      { id: '1', amount: 1000, paidBy: { a: 1000 }, split: { kind: 'equal', members: ['a', 'b', 'c'] } },
      { id: '2', amount: 2500, paidBy: { b: 2500 }, split: { kind: 'shares', shares: { a: 1, b: 2, c: 2 } } },
    ]);
    expect(Object.values(b).reduce((x, y) => x + y, 0)).toBe(0);
  });

  it('una liquidación deja la deuda a cero', () => {
    const b = computeBalances(
      [{ id: '1', amount: 1000, paidBy: { a: 1000 }, split: { kind: 'equal', members: ['a', 'b'] } }],
      [{ id: 's1', from: 'b', to: 'a', amount: 500 }],
    );
    expect(b).toEqual({ a: 0, b: 0 });
  });

  it('rechaza un gasto cuyo pago no cuadra', () => {
    expect(() =>
      computeBalances([{ id: 'x', amount: 1000, paidBy: { a: 900 }, split: { kind: 'equal', members: ['a'] } }]),
    ).toThrow(/mal/);
  });
});

describe('simplifyDebts', () => {
  it('reduce a como máximo n − 1 pagos', () => {
    const t = simplifyDebts({ a: 3000, b: -1000, c: -1000, d: -1000 });
    expect(t).toHaveLength(3);
    expect(t.every((x) => x.to === 'a')).toBe(true);
  });

  it('cadena A→B→C se simplifica a A→C', () => {
    expect(simplifyDebts({ a: -500, b: 0, c: 500 })).toEqual([{ from: 'a', to: 'c', amount: 500 }]);
  });

  it('deja a todo el mundo a cero', () => {
    const balances = { a: 1234, b: -234, c: -700, d: 300, e: -600 };
    const after: Record<string, number> = { ...balances };
    for (const t of simplifyDebts(balances)) {
      after[t.from] += t.amount;
      after[t.to] -= t.amount;
    }
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });

  it('se niega a trabajar con saldos que no cuadran', () => {
    expect(() => simplifyDebts({ a: 100, b: -50 })).toThrow(/no cuadran/);
  });
});
