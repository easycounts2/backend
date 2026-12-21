import { sumCents } from '@/domain';
import { isCategory, type CategoryId } from '@/features/expenses/categories';
import type { Expense } from '@/features/expenses/types';
import { monthOf, previousMonth } from '@/features/planning/rules';

/**
 * Estadísticas del grupo. Misma regla que los saldos: solo cuentan los gastos aceptados.
 * Los pendientes se cuentan aparte para que nadie lea una cifra que aún no es firme.
 */
export interface CategorySlice {
  category: CategoryId;
  cents: number;
  /** Porcentaje entero; la suma de todas las porciones es exactamente 100. */
  percent: number;
}

export interface MonthStats {
  month: string;
  count: number;
  totalCents: number;
  pendingCount: number;
  byCategory: CategorySlice[];
  /** Lo que pagó cada miembro (id → céntimos), de los aceptados. */
  paidBy: Record<string, number>;
}

/** Porcentajes enteros que suman 100 (mayor resto). Vacío si no hay nada. */
export function percents(values: readonly number[]): number[] {
  const total = values.reduce((a, v) => a + v, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((v) => (v * 100) / total);
  const floor = raw.map(Math.floor);
  let left = 100 - floor.reduce((a, v) => a + v, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    floor[i] += 1;
    left -= 1;
  }
  return floor;
}

export function monthStats(expenses: readonly Expense[], month: string): MonthStats {
  const inMonth = expenses.filter((e) => monthOf(e.spent_at) === month);
  const accepted = inMonth.filter((e) => e.status === 'accepted');
  const byCat = new Map<CategoryId, number>();
  const paidBy: Record<string, number> = {};
  for (const e of accepted) {
    const c: CategoryId = isCategory(e.category) ? e.category : 'otros';
    byCat.set(c, (byCat.get(c) ?? 0) + e.amount_cents);
    for (const p of e.payers) paidBy[p.member_id] = (paidBy[p.member_id] ?? 0) + p.amount_cents;
  }
  const entries = [...byCat.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const pct = percents(entries.map(([, v]) => v));
  return {
    month,
    count: accepted.length,
    totalCents: sumCents(accepted.map((e) => e.amount_cents)),
    pendingCount: inMonth.filter((e) => e.status === 'pending' || e.status === 'disputed').length,
    byCategory: entries.map(([category, cents], i) => ({ category, cents, percent: pct[i] })),
    paidBy,
  };
}

/** Total aceptado de los últimos `n` meses, del más antiguo al más reciente. */
export function monthlyTrend(expenses: readonly Expense[], lastMonth: string, n = 6) {
  const months: string[] = [lastMonth];
  while (months.length < n) months.unshift(previousMonth(months[0]));
  return months.map((m) => ({ month: m, cents: monthStats(expenses, m).totalCents }));
}

/** Resumen para compartir sin datos sensibles: ni importes, ni nombres, ni conceptos, ni el nombre del grupo. */
export interface ShareableSummary {
  month: string;
  count: number;
  top: { category: CategoryId; percent: number }[];
  settled: boolean;
}

export function shareableSummary(stats: MonthStats, settled: boolean): ShareableSummary {
  return {
    month: stats.month,
    count: stats.count,
    top: stats.byCategory.slice(0, 3).map(({ category, percent }) => ({ category, percent })),
    settled,
  };
}
