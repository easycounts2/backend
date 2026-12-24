import type { Member } from '@/features/groups/types';

import { nextDates, recurringDate, recurringSplit, repeatBlock, ruleSplit } from '../recurring';
import type { Expense } from '../types';

describe('fechas de un gasto que se repite', () => {
  it('el 31 cae en el último día de los meses cortos, y vuelve al 31', () => {
    expect([1, 2, 3].map((n) => recurringDate('2027-01-31', 'monthly', n))).toEqual([
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
    expect(recurringDate('2028-02-29', 'yearly', 1)).toBe('2029-02-28');
    expect(recurringDate('2028-02-29', 'yearly', 4)).toBe('2032-02-29');
    expect(recurringDate('2026-12-31', 'weekly', 1)).toBe('2027-01-07');
    // Con el cambio de hora no se pierde un día.
    expect(recurringDate('2027-03-22', 'weekly', 1)).toBe('2027-03-29');
  });

  it('el propio gasto es la primera vez', () => {
    expect(nextDates('2026-12-24', 'monthly', '2026-12-24')).toEqual({
      dates: ['2027-01-24', '2027-02-24', '2027-03-24'],
      skipped: false,
    });
  });

  it('un gasto antiguo sigue desde hoy, sin recuperar lo pasado', () => {
    expect(nextDates('2026-09-24', 'monthly', '2026-12-24', 1)).toEqual({ dates: ['2026-12-24'], skipped: true });
    expect(nextDates('2026-09-23', 'monthly', '2026-12-24', 1)).toEqual({ dates: ['2027-01-23'], skipped: true });
  });
});

describe('reparto de la regla', () => {
  const live = new Set(['a', 'b', 'c']);
  it('el céntimo suelto va por el orden de la regla, no por el identificador', () => {
    expect(recurringSplit({ amount_cents: 10000, members: ['c', 'a', 'b'], weights: null }, live)).toEqual({
      c: 3334,
      a: 3333,
      b: 3333,
    });
  });
  it('por importes, cada cual lo suyo', () => {
    expect(recurringSplit({ amount_cents: 1001, members: ['a', 'b'], weights: [1, 1000] }, live)).toEqual({
      a: 1,
      b: 1000,
    });
  });
  it('las reglas antiguas no dicen cómo reparten', () => {
    expect(ruleSplit({ weights: [1, 2] })).toBe('percent');
    expect(ruleSplit({ weights: null })).toBe('equal');
    expect(ruleSplit({ weights: [1, 2], split: 'shares' })).toBe('shares');
  });
});

describe('qué gasto se puede repetir', () => {
  const people = [
    { id: 'a', left_at: null, role: 'owner' },
    { id: 'b', left_at: null, role: 'member' },
    { id: 'fuera', left_at: '2026-01-01', role: 'member' },
    { id: 'mira', left_at: null, role: 'observer' },
  ] as Member[];
  const part = (member_id: string, amount_cents: number) => ({ member_id, amount_cents });
  const ok = {
    payers: [part('a', 10)],
    shares: [part('b', 10), part('fuera', 0)],
    is_extraordinary: false,
    status: 'accepted',
  } as unknown as Expense;

  it('uno normal, aunque esté pendiente', () => {
    expect(repeatBlock(ok, people)).toBeNull();
    expect(repeatBlock({ ...ok, status: 'pending' }, people)).toBeNull();
  });
  it('dice por qué no', () => {
    expect(repeatBlock({ ...ok, payers: [part('a', 5), part('b', 5)] }, people)).toBe('payers');
    expect(repeatBlock({ ...ok, is_extraordinary: true }, people)).toBe('extraordinary');
    expect(repeatBlock({ ...ok, status: 'disputed' }, people)).toBe('status');
    expect(repeatBlock({ ...ok, shares: [part('fuera', 10)] }, people)).toBe('people');
    expect(repeatBlock({ ...ok, payers: [part('mira', 10)] }, people)).toBe('people');
  });
});
