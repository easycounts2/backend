import type { GroupKind } from '@/features/groups/types';

import type { CategoryId } from './categories';
import type { ApprovalMode, ApprovalRule } from './types';

/**
 * Plantillas de reglas: un punto de partida habitual para cada tipo de grupo.
 * Son orientativas: no sustituyen un convenio ni son asesoramiento jurídico, y cada regla
 * se puede editar o borrar después. Los importes están en la divisa del grupo.
 */
export interface TemplateRule {
  category: CategoryId | null;
  maxAmountCents: number | null;
  mode: ApprovalMode;
  docDays: number | null;
}

export interface RuleTemplate {
  id: 'piso' | 'pareja' | 'viaje' | 'coparentalidad' | 'amigos';
  rules: TemplateRule[];
}

const r = (
  category: CategoryId | null,
  maxAmountCents: number | null,
  mode: ApprovalMode,
  docDays: number | null = null,
) => ({
  category,
  maxAmountCents,
  mode,
  docDays,
});

export const RULE_TEMPLATES: readonly RuleTemplate[] = [
  {
    // Lo de diario no se pregunta; los recibos de la casa cuentan y se pueden discutir.
    id: 'piso',
    rules: [r('supermercado', 6000, 'preapproved'), r('casa', null, 'inform'), r(null, 2000, 'preapproved')],
  },
  { id: 'pareja', rules: [r(null, 5000, 'preapproved')] },
  // De viaje se apunta deprisa: cuenta al momento y cualquiera puede ponerlo en disputa.
  { id: 'viaje', rules: [r(null, null, 'inform')] },
  {
    // Esquema frecuente en convenios: ordinarios sin permiso, extraordinarios con permiso previo,
    // y médicos urgentes que cuentan ya con el justificante después.
    id: 'coparentalidad',
    rules: [
      r('supermercado', null, 'preapproved'),
      r('ropa', 10000, 'preapproved'),
      r('salud', null, 'urgent', 7),
      r('educacion', null, 'ask'),
      r(null, null, 'ask'),
    ],
  },
  { id: 'amigos', rules: [r(null, 3000, 'preapproved')] },
];

/** La plantilla del tipo de grupo va primero; «otro» no tiene plantilla propia. */
export function templatesFor(kind: GroupKind): RuleTemplate[] {
  return [...RULE_TEMPLATES].sort((a, b) => (a.id === kind ? -1 : b.id === kind ? 1 : 0));
}

/** Reglas de la plantilla que aún no existen (misma categoría e importe). Aplicar dos veces no duplica. */
export function missingRules(template: RuleTemplate, existing: readonly ApprovalRule[]): TemplateRule[] {
  return template.rules.filter(
    (t) => !existing.some((e) => e.category === t.category && e.max_amount_cents === t.maxAmountCents),
  );
}
