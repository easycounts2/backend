/** Lo que enseña la portada de un grupo y su calendario. Solo lee y suma: no apunta ni decide nada. */
import { recurringDate, recurringSplit } from '@/features/expenses/recurring';
import { type CategoryId, isCategory } from '@/features/expenses/categories';
import { needsMyDecision } from '@/features/expenses/rules';
import type { Expense, RecurringExpense } from '@/features/expenses/types';
import { monthOf } from '@/features/planning/rules';

/** El mes de al lado (AAAA-MM-01). */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 10);
}
export const lastDay = (month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Los días de un mes en semanas de lunes a domingo; null, el hueco de antes y de después. */
export function monthGrid(month: string): (string | null)[][] {
  const total = Number(lastDay(month).slice(8));
  const before = (new Date(`${month}T00:00:00Z`).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array<null>(before).fill(null),
    ...Array.from({ length: total }, (_, i) => `${month.slice(0, 8)}${String(i + 1).padStart(2, '0')}`),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** Gastos de un mes, o todos si no se cuenta por meses. */
export const inPeriod = (expenses: readonly Expense[], month: string | null) =>
  month ? expenses.filter((e) => monthOf(e.spent_at) === month) : [...expenses];

/** Lo aceptado: lo demás aún no cuenta. `mine` es la parte de quien mira; `paid`, lo que puso. */
export function totals(expenses: readonly Expense[], me: string | null | undefined) {
  const sum = { total: 0, mine: 0, paid: 0, count: 0 };
  for (const e of expenses) {
    if (e.status !== 'accepted') continue;
    sum.count += 1;
    sum.total += e.amount_cents;
    sum.mine += e.shares.find((s) => s.member_id === me)?.amount_cents ?? 0;
    sum.paid += e.payers.find((p) => p.member_id === me)?.amount_cents ?? 0;
  }
  return sum;
}

export const newestFirst = (a: Expense, b: Expense) =>
  a.spent_at === b.spent_at ? b.created_at.localeCompare(a.created_at) : a.spent_at < b.spent_at ? 1 : -1;

/**
 * Los gastos de la lista, según quién los apuntó. En el mes en curso entra también lo que espera tu decisión
 * de meses anteriores: si no, quedaría escondido.
 */
export function addedBy(
  expenses: readonly Expense[],
  who: 'others' | 'mine',
  { month, current, userId, me }: { month: string | null; current: string; userId: string | null; me?: string | null },
): Expense[] {
  return expenses
    .filter((e) => (e.created_by !== null && e.created_by === userId) === (who === 'mine'))
    .filter(
      (e) =>
        !month || monthOf(e.spent_at) === month || (month === current && e.spent_at < month && needsMyDecision(e, me)),
    )
    .sort((a, b) => Number(needsMyDecision(b, me)) - Number(needsMyDecision(a, me)) || newestFirst(a, b));
}

export interface Receipt {
  key: string;
  name: string;
  date: string;
  cents: number;
  /** Quien lo paga. */
  payer: string;
  /** La parte de quien mira. */
  mine: number;
  /** El gasto ya apuntado; null si aún no ha llegado su día. */
  expense: Expense | null;
}

const byDate = (a: Receipt, b: Receipt) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name);

/** Las próximas veces de cada regla en marcha, desde lo ya apuntado y hasta `until` incluido. */
export function comingReceipts(
  rules: readonly RecurringExpense[],
  live: ReadonlySet<string>,
  me: string | null | undefined,
  until: string,
): Receipt[] {
  const out: Receipt[] = [];
  for (const r of rules) {
    const split = recurringSplit(r, live);
    if (!r.active || !live.has(r.payer_member) || !Object.keys(split).length) continue;
    for (let n = 0, date = r.anchor_on; date <= until; n += 1, date = recurringDate(r.anchor_on, r.frequency, n)) {
      if (date < r.next_on) continue;
      out.push({
        key: `${r.id}:${date}`,
        name: r.description,
        date,
        cents: r.amount_cents,
        payer: r.payer_member,
        mine: split[me ?? ''] ?? 0,
        expense: null,
      });
    }
  }
  return out.sort(byDate);
}

/** Los recibos de un mes: los que faltan y los que ya se han apuntado solos. Los rechazados no están. */
export function monthReceipts(
  rules: readonly RecurringExpense[],
  expenses: readonly Expense[],
  live: ReadonlySet<string>,
  me: string | null | undefined,
  month: string,
): { coming: Receipt[]; done: Receipt[] } {
  const done = expenses
    .filter((e) => e.recurring_id && e.status !== 'rejected' && monthOf(e.spent_at) === month)
    .map((e) => ({
      key: e.id,
      name: e.description,
      date: e.spent_at,
      cents: e.amount_cents,
      payer: e.payers[0]?.member_id ?? '',
      mine: e.shares.find((s) => s.member_id === me)?.amount_cents ?? 0,
      expense: e,
    }))
    .sort((a, b) => byDate(b, a));
  return { coming: comingReceipts(rules, live, me, lastDay(month)).filter((r) => r.date >= month), done };
}

/** Gasto aceptado del periodo por hijo; null es lo que no lleva ninguno. */
export function byChild(expenses: readonly Expense[]): Map<string | null, number> {
  const out = new Map<string | null, number>();
  for (const e of expenses) {
    if (e.status !== 'accepted') continue;
    const key = e.child_id ?? null;
    out.set(key, (out.get(key) ?? 0) + e.amount_cents);
  }
  return out;
}

/** Lo reunido sobre lo que hace falta, hacia abajo: el 100 % solo sale si es verdad. */
export const goalPercent = (saved: number, target: number) => Math.min(100, Math.floor((saved * 100) / target));

export interface Day {
  date: string;
  /** Lo aceptado de ese día: lo pendiente se ve, pero no suma. */
  cents: number;
  expenses: Expense[];
}

/** Los gastos por día, lo último primero. Los rechazados no salen. */
export function byDay(expenses: readonly Expense[]): Day[] {
  const out: Day[] = [];
  for (const e of [...expenses].sort(newestFirst)) {
    if (e.status === 'rejected') continue;
    let day = out.at(-1);
    if (day?.date !== e.spent_at) out.push((day = { date: e.spent_at, cents: 0, expenses: [] }));
    day.expenses.push(e);
    if (e.status === 'accepted') day.cents += e.amount_cents;
  }
  return out;
}

/** Lo aceptado por categoría, de más a menos. Suma justo el total: lo que no lleva categoría va a «otros». */
export function byCategory(expenses: readonly Expense[]): { category: CategoryId; cents: number }[] {
  const sums = new Map<CategoryId, number>();
  for (const e of expenses) {
    if (e.status !== 'accepted') continue;
    const key = isCategory(e.category) ? e.category : 'otros';
    sums.set(key, (sums.get(key) ?? 0) + e.amount_cents);
  }
  return [...sums].map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents);
}
