import { expectedMode } from '../approvalRules';
import { isRunning, missingMembers, rulesInForce, type RulesAgreement, waitsForMe } from '../agreement';
import type { ApprovalRule } from '../types';

const rule = (id: string, mode: ApprovalRule['mode'], category: string | null): ApprovalRule => ({
  id,
  group_id: 'g',
  category,
  max_amount_cents: null,
  mode,
  doc_days: mode === 'urgent' ? 7 : null,
  created_at: '2026-12-27T10:00:00Z',
});
const rules = [
  rule('compra', 'preapproved', 'supermercado'),
  rule('salud', 'urgent', 'salud'),
  rule('cole', 'ask', null),
];
const agreement: RulesAgreement = {
  required: true,
  hash: 'x',
  items: [
    { rule: null, missing: ['bruno'] },
    { rule: 'compra', missing: [] },
    { rule: 'salud', missing: ['bruno', 'carla'] },
  ],
};

describe('contar sin preguntar', () => {
  it('la regla que espera a alguien pide permiso; la acordada, no', () => {
    const now = rulesInForce(rules, agreement);
    expect(expectedMode(now, 'supermercado', 100, false)).toBe('preapproved');
    expect(expectedMode(now, 'salud', 100, false)).toBe('ask');
    expect(expectedMode(now, 'ocio', 100, false)).toBe('ask');
  });
  it('el interruptor tampoco vale hasta que lo aceptan todos', () => {
    expect(isRunning(agreement, null)).toBe(false);
    expect(isRunning({ ...agreement, items: [{ rule: null, missing: [] }] }, null)).toBe(true);
  });
  it('sin saber quién ha aceptado, no promete que cuente', () => {
    expect(isRunning(null, null)).toBe(false);
    expect(rulesInForce(rules, null).every((r) => r.mode === 'ask')).toBe(true);
  });
  it('dice quién falta una sola vez, y si soy yo', () => {
    expect(missingMembers(agreement)).toEqual(['bruno', 'carla']);
    expect(waitsForMe(agreement, 'carla')).toBe(true);
    expect(waitsForMe(agreement, 'ana')).toBe(false);
    expect(waitsForMe(null, 'ana')).toBe(false);
  });
});
