import type { Expense } from '@/features/expenses/types';

import type { Budget, SplitPreset, SplitPresetRow } from './types';

/** Agrupa las filas del servidor en un reparto por combinación categoría/hijo. */
export function groupPresets(rows: readonly SplitPresetRow[]): SplitPreset[] {
  const map = new Map<string, SplitPreset>();
  for (const r of rows) {
    const key = `${r.category ?? ''}|${r.child_id ?? ''}`;
    const p = map.get(key) ?? { category: r.category, child_id: r.child_id, values: {} };
    p.values[r.member_id] = Number(r.basis_points);
    map.set(key, p);
  }
  return [...map.values()];
}

/**
 * El reparto pactado que corresponde a un gasto. Gana el más concreto:
 * categoría + hijo, después solo hijo, después solo categoría.
 */
export function presetFor(
  presets: readonly SplitPreset[],
  category: string | null,
  childId: string | null,
): SplitPreset | null {
  const exact = presets.find((p) => p.category && p.child_id && p.category === category && p.child_id === childId);
  if (exact) return exact;
  const byChild = childId ? presets.find((p) => !p.category && p.child_id === childId) : undefined;
  if (byChild) return byChild;
  const byCategory = category ? presets.find((p) => p.category === category && !p.child_id) : undefined;
  return byCategory ?? null;
}

/** Suma de puntos básicos; un reparto vale solo si suma exactamente 10000 (100 %). */
export const presetTotal = (values: Record<string, number>) => Object.values(values).reduce((a, v) => a + v, 0);

/** Convierte «60,5» → 6050 puntos básicos. null si no es un porcentaje válido entre 0 y 100. */
export function parsePercent(text: string): number | null {
  const s = text.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return null;
  const bp = Math.round(Number(s) * 100);
  return bp >= 0 && bp <= 10000 ? bp : null;
}

/** Primer día del mes (AAAA-MM-01) de una fecha AAAA-MM-DD. */
export const monthOf = (isoDay: string) => `${isoDay.slice(0, 7)}-01`;

/** Mes anterior a uno dado (AAAA-MM-01). */
export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  return `${py}-${String(pm).padStart(2, '0')}-01`;
}

export type BudgetLevel = 'ok' | 'near' | 'over';

export interface BudgetProgress {
  budget: Budget;
  /** Aceptado más pendiente: lo ya comprometido este mes. */
  spentCents: number;
  /** Proporción gastada (0–1+). */
  ratio: number;
  level: BudgetLevel;
}

/** Aviso al 80 %: deja margen para hablarlo antes de pasarse. */
export const BUDGET_WARNING = 0.8;

/** Cuánto se lleva gastado de cada presupuesto en el mes (aceptados y pendientes; no rechazados ni en disputa). */
export function budgetProgress(
  budgets: readonly Budget[],
  expenses: readonly Expense[],
  month: string,
): BudgetProgress[] {
  const inMonth = expenses.filter(
    (e) => monthOf(e.spent_at) === month && (e.status === 'accepted' || e.status === 'pending'),
  );
  return [...budgets]
    .sort((a, b) => (a.category === null ? -1 : b.category === null ? 1 : a.category.localeCompare(b.category)))
    .map((budget) => {
      const spentCents = inMonth
        .filter((e) => budget.category === null || e.category === budget.category)
        .reduce((a, e) => a + e.amount_cents, 0);
      const ratio = budget.amount_cents > 0 ? spentCents / budget.amount_cents : 0;
      const level: BudgetLevel = ratio > 1 ? 'over' : ratio >= BUDGET_WARNING ? 'near' : 'ok';
      return { budget, spentCents, ratio, level };
    });
}

/**
 * Meses que se pueden cerrar: ya terminados, con algún gasto y sin cerrar. Del más reciente al más antiguo.
 * `today` es AAAA-MM-DD.
 */
export function closableMonths(
  expenses: readonly Pick<Expense, 'spent_at'>[],
  closedMonths: readonly string[],
  today: string,
): string[] {
  const current = monthOf(today);
  const closed = new Set(closedMonths.map((m) => m.slice(0, 10)));
  const months = new Set(expenses.map((e) => monthOf(e.spent_at)).filter((m) => m < current && !closed.has(m)));
  return [...months].sort().reverse();
}

/** Huella legible: los primeros 16 caracteres en grupos de 4 (suficiente para compararla de palabra). */
export const shortHash = (hash: string) => (hash.slice(0, 16).match(/.{1,4}/g) ?? []).join(' ');
