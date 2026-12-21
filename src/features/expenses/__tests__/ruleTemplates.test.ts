import { isCategory } from '../categories';
import { missingRules, RULE_TEMPLATES, templatesFor } from '../ruleTemplates';
import type { ApprovalRule } from '../types';

describe('plantillas de reglas', () => {
  it('todas las reglas son válidas para el servidor', () => {
    for (const tpl of RULE_TEMPLATES) {
      for (const rule of tpl.rules) {
        if (rule.category !== null) expect(isCategory(rule.category)).toBe(true);
        if (rule.maxAmountCents !== null)
          expect(Number.isInteger(rule.maxAmountCents) && rule.maxAmountCents > 0).toBe(true);
        expect(rule.mode === 'urgent').toBe(rule.docDays !== null);
        if (rule.docDays !== null) expect(rule.docDays >= 1 && rule.docDays <= 60).toBe(true);
      }
    }
  });

  it('la del tipo de grupo va primero', () => {
    expect(templatesFor('coparentalidad')[0].id).toBe('coparentalidad');
    expect(templatesFor('otro')).toHaveLength(RULE_TEMPLATES.length);
  });

  it('aplicar dos veces no duplica', () => {
    const tpl = RULE_TEMPLATES.find((t) => t.id === 'piso')!;
    const existing = [
      { category: 'supermercado', max_amount_cents: 6000 },
      { category: 'casa', max_amount_cents: 5000 },
    ] as ApprovalRule[];
    expect(missingRules(tpl, existing).map((x) => x.category)).toEqual(['casa', null]);
  });
});
