import { sumCents } from '@/domain';
import { isSquare } from '@/domain/balances';
import { type CategoryId, isCategory } from '@/features/expenses/categories';
import type { BalanceRow, Expense, Settlement } from '@/features/expenses/types';
import { previousMonth } from '@/features/planning/rules';

import { percents } from './stats';

/** Resumen de un año del grupo. Igual que los saldos: solo gastos aceptados. */
export interface YearStats {
  year: number;
  count: number;
  top: { category: CategoryId; percent: number }[];
  /** Meses ya terminados, con gastos, que acabaron con todo el grupo a cero según las fechas apuntadas. */
  squareMonths: number;
}

const live = (s: Settlement) => !s.voided_at;

export function yearStats(
  expenses: readonly Expense[],
  settlements: readonly Settlement[],
  year: number,
  today: string,
): YearStats {
  const accepted = expenses.filter((e) => e.status === 'accepted');
  const mine = accepted.filter((e) => e.spent_at.startsWith(`${year}-`));
  const byCat = new Map<CategoryId, number>();
  for (const e of mine) {
    const c: CategoryId = isCategory(e.category) ? e.category : 'otros';
    byCat.set(c, sumCents([byCat.get(c) ?? 0, e.amount_cents]));
  }
  const entries = [...byCat.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const pct = percents(entries.map(([, v]) => v));
  const months = [...new Set(mine.map((e) => e.spent_at.slice(0, 7)))].filter((m) => m < today.slice(0, 7));
  const squareMonths = months.filter((m) => {
    // «2026-04-31» no existe, pero como texto va detrás de cualquier día de abril y delante de mayo.
    const end = `${m}-31`;
    return isSquare(
      accepted.filter((e) => e.spent_at <= end),
      settlements.filter((s) => live(s) && s.settled_on <= end),
    );
  }).length;
  return {
    year,
    count: mine.length,
    top: entries.slice(0, 3).map(([category], i) => ({ category, percent: pct[i] })),
    squareMonths,
  };
}

/** Años con gastos aceptados, del más reciente al más antiguo. */
export const yearsOf = (expenses: readonly Expense[]): number[] =>
  [...new Set(expenses.filter((e) => e.status === 'accepted').map((e) => Number(e.spent_at.slice(0, 4))))].sort(
    (a, b) => b - a,
  );

/** El último mes anterior (AAAA-MM-01) con gastos aceptados; si no hay, el más reciente de todos. */
export function lastMonthWithExpenses(expenses: readonly Expense[], month: string): string | null {
  const months = [
    ...new Set(expenses.filter((e) => e.status === 'accepted').map((e) => `${e.spent_at.slice(0, 7)}-01`)),
  ].sort();
  return months.filter((m) => m < month).at(-1) ?? months.filter((m) => m !== month).at(-1) ?? null;
}

/**
 * Lo que se puede decir al quedar al día: cuántos gastos lleva el mes. Solo si es verdad para todo el grupo:
 * nadie debe nada y nada espera una respuesta. Si no, null y no se dice nada.
 */
export function closingCount(
  expenses: readonly Expense[],
  balances: readonly BalanceRow[],
  today: string,
): number | null {
  if (!balances.length || balances.some((b) => b.net_cents !== 0)) return null;
  if (expenses.some((e) => e.status === 'pending' || e.status === 'disputed')) return null;
  const n = expenses.filter((e) => e.status === 'accepted' && e.spent_at.startsWith(today.slice(0, 7))).length;
  return n || null;
}

/** La primera semana del mes: de qué grupos se puede ver ya el mes anterior. Solo los que tuvieron gastos. */
export function monthReady(expenses: readonly Expense[], today: string): { month: string; groupIds: string[] } | null {
  if (Number(today.slice(8, 10)) > 7) return null;
  const month = previousMonth(`${today.slice(0, 7)}-01`);
  const groupIds = [
    ...new Set(
      expenses
        .filter((e) => e.status === 'accepted' && e.spent_at.startsWith(month.slice(0, 7)))
        .map((e) => e.group_id),
    ),
  ];
  return groupIds.length ? { month, groupIds } : null;
}
