/** Lo que enseñan los círculos de Reglas y de Gastos recurrentes. Solo lee: no decide ni apunta nada. */
import { expectedMode } from './approvalRules';
import { recurringSplit } from './recurring';
import type { ApprovalRule, RecurringExpense } from './types';

export type Freedom =
  | { kind: 'all' }
  | { kind: 'none' }
  /** Cuenta sin preguntar hasta ese importe; por encima, pide permiso. */
  | { kind: 'upTo'; cents: number }
  /** No cabe en una frase (p. ej. los pequeños piden permiso y los grandes no). */
  | { kind: 'mixed' };

/** Qué cuenta sin preguntar en general. Las categorías con regla propia van aparte. */
export function generalFreedom(rules: readonly ApprovalRule[], autoAccept: boolean): Freedom {
  const general = rules.filter((r) => r.category === null);
  const limits = [...new Set(general.flatMap((r) => (r.max_amount_cents === null ? [] : [r.max_amount_cents])))].sort(
    (a, b) => a - b,
  );
  // Un tramo por umbral y otro por encima del último.
  const free = [...limits, (limits.at(-1) ?? 0) + 1].map(
    (cents) => expectedMode(general, null, cents, autoAccept) !== 'ask',
  );
  const firstAsk = free.indexOf(false);
  if (firstAsk === -1) return { kind: 'all' };
  if (firstAsk === 0) return free.includes(true) ? { kind: 'mixed' } : { kind: 'none' };
  return free.indexOf(true, firstAsk) === -1 ? { kind: 'upTo', cents: limits[firstAsk - 1] } : { kind: 'mixed' };
}

/**
 * Lo fijo de cada mes: tu parte y el total. Solo reglas activas y mensuales, repartidas igual que en el
 * servidor (generar_recurrentes): entre quienes siguen, en el orden de la regla.
 */
export function monthlyCommitment(
  rules: readonly RecurringExpense[],
  liveIds: ReadonlySet<string>,
  meId: string | null | undefined,
): { mine: number; total: number } {
  let mine = 0;
  let total = 0;
  for (const r of rules) {
    const split = recurringSplit(r, liveIds);
    if (!r.active || r.frequency !== 'monthly' || !Object.keys(split).length || !liveIds.has(r.payer_member)) continue;
    total += r.amount_cents;
    mine += split[meId ?? ''] ?? 0;
  }
  return { mine, total };
}
