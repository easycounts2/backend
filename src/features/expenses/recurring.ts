/** Reglas puras de los gastos recurrentes: reparto y parada. */
import { type Cents, type Split, splitExpense } from '@/domain';
import type { Member } from '@/features/groups/types';

import type { RecurringExpense } from './types';

type Rule = Pick<RecurringExpense, 'amount_cents' | 'members' | 'weights'>;

/**
 * Lo que toca a cada persona que sigue en el grupo, igual que lo calcula el servidor: a partes iguales o según
 * los porcentajes de la regla. Si alguien se ha ido, su parte se reparte entre los demás en la misma proporción.
 */
export function recurringSplit(rule: Rule, live: ReadonlySet<string>): Split {
  const parts = rule.members
    .map((id, i) => [id, rule.weights?.[i] ?? 1] as const)
    .filter(([id]) => live.has(id))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const total = parts.reduce((sum, [, w]) => sum + w, 0);
  if (!total) return {};
  return splitExpense(rule.amount_cents as Cents, { kind: 'shares', shares: Object.fromEntries(parts) });
}

/** Quién falta para que la regla funcione: quien paga o quien la creó ya no está. Null si está en marcha o en pausa. */
export function stoppedBy(
  rule: Pick<RecurringExpense, 'active' | 'payer_member' | 'created_by'>,
  members: readonly Member[],
): 'payer' | 'creator' | null {
  if (rule.active) return null;
  const here = members.filter((m) => !m.left_at);
  if (!here.some((m) => m.id === rule.payer_member)) return 'payer';
  if (!rule.created_by || !here.some((m) => m.user_id === rule.created_by)) return 'creator';
  return null;
}
