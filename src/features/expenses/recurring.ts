/** Reglas puras de los gastos recurrentes: fechas, reparto, parada y qué gasto se puede repetir. */
import { type Cents, type Split, splitExpense } from '@/domain';
import type { Member } from '@/features/groups/types';

import type { Expense, Recurrence, RecurringExpense, SplitKind } from './types';

type Rule = Pick<RecurringExpense, 'amount_cents' | 'members' | 'weights'>;

/**
 * Lo que toca a cada persona que sigue en el grupo, igual que lo calcula el servidor (private.repartir): según los
 * pesos de la regla y, en empate, por su orden. Si alguien se ha ido, su parte se reparte en la misma proporción.
 */
export function recurringSplit(rule: Rule, live: ReadonlySet<string>): Split {
  const parts = rule.members.map((id, i) => [id, rule.weights?.[i] ?? 1] as const).filter(([id]) => live.has(id));
  const total = parts.reduce((sum, [, w]) => sum + w, 0);
  if (!total) return {};
  return splitExpense(rule.amount_cents as Cents, { kind: 'shares', shares: Object.fromEntries(parts) });
}

/** Cómo reparte una regla. Las anteriores a poder elegir no lo dicen: con pesos eran porcentajes. */
export const ruleSplit = (rule: Pick<RecurringExpense, 'split' | 'weights'>): SplitKind =>
  rule.split ?? (rule.weights ? 'percent' : 'equal');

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

/** La vez n de una fecha, como private.recurring_date: el 31 cae en el último día de los meses cortos. */
export function recurringDate(anchor: string, frequency: Recurrence, n: number): string {
  const [y, m, d] = anchor.split('-').map(Number);
  if (frequency === 'weekly') return new Date(Date.UTC(y, m - 1, d + 7 * n)).toISOString().slice(0, 10);
  const month = m - 1 + (frequency === 'monthly' ? n : 12 * n);
  const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, month, Math.min(d, last))).toISOString().slice(0, 10);
}

/**
 * Las próximas fechas si se repite un gasto. El propio gasto es la primera vez y las que ya pasaron no se recuperan
 * (`skipped`): pudieron apuntarse a mano. Es lo mismo que hace hacer_recurrente en el servidor.
 */
export function nextDates(
  spentAt: string,
  frequency: Recurrence,
  today: string,
  count = 3,
): { dates: string[]; skipped: boolean } {
  let n = 1;
  while (recurringDate(spentAt, frequency, n) < today) n += 1;
  return {
    dates: Array.from({ length: count }, (_, i) => recurringDate(spentAt, frequency, n + i)),
    skipped: n > 1,
  };
}

export type RepeatBlock = 'payers' | 'extraordinary' | 'people' | 'status';

/** Por qué no se puede repetir un gasto, o null. El servidor lo vuelve a comprobar. */
export function repeatBlock(
  expense: Pick<Expense, 'payers' | 'shares' | 'is_extraordinary' | 'status'>,
  members: readonly Member[],
): RepeatBlock | null {
  if (expense.status === 'rejected' || expense.status === 'disputed') return 'status';
  if (expense.is_extraordinary) return 'extraordinary';
  const payers = expense.payers.filter((p) => p.amount_cents !== 0);
  if (payers.length !== 1) return 'payers';
  const here = new Set(members.filter((m) => !m.left_at && m.role !== 'observer').map((m) => m.id));
  const involved = [...payers, ...expense.shares.filter((s) => s.amount_cents !== 0)];
  return involved.every((x) => here.has(x.member_id)) ? null : 'people';
}
