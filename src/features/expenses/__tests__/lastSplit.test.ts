import { lastSplitFor, sameSplit } from '../lastSplit';
import type { Expense } from '../types';

const luz = (over: Partial<Expense> = {}) =>
  ({
    description: 'Luz',
    status: 'accepted',
    split: 'percent',
    spent_at: '2026-11-01',
    created_at: '2026-11-01T10:00:00Z',
    shares: [
      { member_id: 'ana', amount_cents: 6000, weight: 6000 },
      { member_id: 'bruno', amount_cents: 4000, weight: 4000 },
    ],
    ...over,
  }) as Expense;

describe('reparto de la última vez', () => {
  it('el más reciente con el mismo concepto, sin mirar tildes ni mayúsculas', () => {
    const older = luz({ split: 'equal', spent_at: '2026-10-01' });
    expect(lastSplitFor([older, luz()], ' LÚZ ', ['ana', 'bruno', 'eva'])).toEqual({
      kind: 'percent',
      participants: ['ana', 'bruno'],
      values: { ana: '60', bruno: '40' },
    });
  });

  it('no propone nada si no sirve', () => {
    const ids = ['ana', 'bruno'];
    expect(lastSplitFor([luz()], 'Agua', ids)).toBeNull();
    expect(lastSplitFor([luz({ status: 'rejected' })], 'Luz', ids)).toBeNull();
    expect(lastSplitFor([luz({ split: 'exact' })], 'Luz', ids)).toBeNull();
    expect(lastSplitFor([luz()], 'Luz', ['ana'])).toBeNull();
    expect(lastSplitFor([luz()], 'lu', ids)).toBeNull();
  });

  it('sabe si ya está puesto', () => {
    const last = lastSplitFor([luz()], 'Luz', ['ana', 'bruno'])!;
    expect(sameSplit(last, last)).toBe(true);
    expect(sameSplit(last, { ...last, values: { ana: '50', bruno: '50' } })).toBe(false);
    expect(sameSplit(last, { ...last, kind: 'equal' })).toBe(false);
  });
});
