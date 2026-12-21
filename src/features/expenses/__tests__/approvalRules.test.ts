import type { Member } from '@/features/groups/types';

import { canDispute, expectedMode, matchRule, silenceMissing } from '../approvalRules';
import type { ApprovalRule, Expense } from '../types';

const rule = (p: Partial<ApprovalRule>): ApprovalRule => ({
  id: p.id ?? Math.random().toString(36),
  group_id: 'g',
  category: null,
  max_amount_cents: null,
  mode: 'ask',
  doc_days: null,
  created_at: '2026-12-21T10:00:00Z',
  ...p,
});

describe('matchRule (igual que el servidor)', () => {
  const rules = [
    rule({ id: 'general', mode: 'inform' }),
    rule({ id: 'super50', category: 'supermercado', max_amount_cents: 5000, mode: 'preapproved' }),
    rule({ id: 'super200', category: 'supermercado', max_amount_cents: 20000, mode: 'inform' }),
    rule({ id: 'salud', category: 'salud', mode: 'urgent', doc_days: 7 }),
    rule({ id: 'gen100', max_amount_cents: 10000, mode: 'preapproved' }),
  ];

  it('la de la categoría manda sobre la general', () => {
    expect(matchRule(rules, 'salud', 50000)?.id).toBe('salud');
  });
  it('dentro de la categoría, el umbral más bajo que cubre el gasto', () => {
    expect(matchRule(rules, 'supermercado', 3000)?.id).toBe('super50');
    expect(matchRule(rules, 'supermercado', 5000)?.id).toBe('super50');
    expect(matchRule(rules, 'supermercado', 5001)?.id).toBe('super200');
  });
  it('si ninguna de su categoría lo cubre, pasa a las generales', () => {
    expect(matchRule(rules, 'supermercado', 30000)?.id).toBe('general');
    expect(matchRule(rules, 'ocio', 8000)?.id).toBe('gen100');
    expect(matchRule(rules, null, 80000)?.id).toBe('general');
  });
  it('sin reglas: pedir permiso, salvo aceptar automáticamente', () => {
    expect(expectedMode([], 'ocio', 100, false)).toBe('ask');
    expect(expectedMode([], 'ocio', 100, true)).toBe('preapproved');
    expect(expectedMode(rules, 'salud', 100, false)).toBe('urgent');
  });
});

describe('canDispute', () => {
  const base = {
    status: 'accepted',
    created_by: 'u-ana',
    payers: [{ member_id: 'm-ana', amount_cents: 2000 }],
    shares: [
      { member_id: 'm-ana', amount_cents: 1000 },
      { member_id: 'm-bruno', amount_cents: 1000 },
    ],
  } as unknown as Expense;

  it('solo otra persona implicada y con el gasto contando', () => {
    expect(canDispute(base, 'm-bruno', 'u-bruno')).toBe(true);
    expect(canDispute(base, 'm-ana', 'u-ana')).toBe(false);
    expect(canDispute(base, 'm-carla', 'u-carla')).toBe(false);
    expect(canDispute({ ...base, status: 'pending' }, 'm-bruno', 'u-bruno')).toBe(false);
  });
});

describe('silenceMissing', () => {
  const m = (id: string, p: Partial<Member> = {}) =>
    ({ id, user_id: `u-${id}`, role: 'member', left_at: null, ...p }) as Member;
  it('solo cuentan las personas con cuenta que deciden', () => {
    const members = [m('ana'), m('bruno'), m('obs', { role: 'observer' }), m('dani', { user_id: null })];
    expect(silenceMissing(members, ['ana']).map((x) => x.id)).toEqual(['bruno']);
    expect(silenceMissing(members, ['ana', 'bruno'])).toEqual([]);
  });
});
