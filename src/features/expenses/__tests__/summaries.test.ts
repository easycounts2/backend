import { generalFreedom, monthlyCommitment } from '../summaries';
import type { ApprovalRule, RecurringExpense } from '../types';

const rule = (mode: ApprovalRule['mode'], max: number | null = null, category: string | null = null): ApprovalRule => ({
  id: `${mode}${max}${category}`,
  group_id: 'g',
  category,
  max_amount_cents: max,
  mode,
  doc_days: null,
  created_at: '2026-12-21T10:00:00Z',
});

const recurring = (p: Partial<RecurringExpense>): RecurringExpense => ({
  id: 'x',
  group_id: 'g',
  description: 'Internet',
  category: null,
  amount_cents: 1000,
  payer_member: 'a',
  members: ['c', 'a', 'b'],
  frequency: 'monthly',
  anchor_on: '2026-12-01',
  next_on: '2027-01-01',
  active: true,
  created_by: 'u',
  ...p,
});

describe('generalFreedom', () => {
  it('sin reglas depende de aceptar automáticamente', () => {
    expect(generalFreedom([], false)).toEqual({ kind: 'none' });
    expect(generalFreedom([], true)).toEqual({ kind: 'all' });
  });
  it('hasta un importe y, por encima, con permiso', () => {
    expect(generalFreedom([rule('preapproved', 2000)], false)).toEqual({ kind: 'upTo', cents: 2000 });
    expect(generalFreedom([rule('preapproved', 2000), rule('inform', 5000)], false)).toEqual({
      kind: 'upTo',
      cents: 5000,
    });
  });
  it('las reglas de una categoría no cuentan como generales', () => {
    expect(generalFreedom([rule('preapproved', null, 'salud')], false)).toEqual({ kind: 'none' });
  });
  it('no simplifica lo que no cabe en una frase', () => {
    expect(generalFreedom([rule('ask', 2000), rule('inform')], false)).toEqual({ kind: 'mixed' });
    expect(generalFreedom([rule('inform', 1000), rule('ask', 2000), rule('inform')], false)).toEqual({ kind: 'mixed' });
  });
});

describe('monthlyCommitment', () => {
  const live = new Set(['a', 'b', 'c']);
  it('reparte el céntimo sobrante por el orden de la regla, como el servidor', () => {
    expect(monthlyCommitment([recurring({})], live, 'c')).toEqual({ mine: 334, total: 1000 });
    expect(monthlyCommitment([recurring({})], live, 'a')).toEqual({ mine: 333, total: 1000 });
  });
  it('las partes de todos suman el total', () => {
    const rules = [recurring({}), recurring({ amount_cents: 129001 }), recurring({ members: ['b', 'c'] })];
    const sum = ['a', 'b', 'c'].reduce((s, m) => s + monthlyCommitment(rules, live, m).mine, 0);
    expect(sum).toBe(monthlyCommitment(rules, live, 'a').total);
  });
  it('fuera las pausadas, las que no son mensuales y quien ya no está', () => {
    const rules = [recurring({ active: false }), recurring({ frequency: 'yearly' }), recurring({ payer_member: 'z' })];
    expect(monthlyCommitment(rules, live, 'a')).toEqual({ mine: 0, total: 0 });
    expect(monthlyCommitment([recurring({ members: ['a', 'z'] })], live, 'a')).toEqual({ mine: 1000, total: 1000 });
  });
});
