/** Hijos, reparto pactado, presupuesto mensual y cierres de mes (fase 2 del prompt). */

export interface Child {
  id: string;
  group_id: string;
  name: string;
  archived_at: string | null;
}

/** Una fila por persona: qué parte (en puntos básicos, 10000 = 100 %) le toca en esa categoría y/o hijo. */
export interface SplitPresetRow {
  group_id: string;
  category: string | null;
  child_id: string | null;
  member_id: string;
  basis_points: number;
}

/** Reparto pactado ya agrupado: una combinación categoría/hijo con los porcentajes de cada persona. */
export interface SplitPreset {
  category: string | null;
  child_id: string | null;
  values: Record<string, number>;
}

export interface Budget {
  id: string;
  group_id: string;
  category: string | null;
  amount_cents: number;
}

export interface MonthSnapshot {
  month: string;
  currency: string;
  expenses: number;
  total_cents: number;
  pending: number;
  disputed: number;
  by_category: Record<string, number>;
  by_child: Record<string, number>;
  by_member: Record<string, { paid: number; owed: number }>;
  balances_at_close: Record<string, number>;
}

export interface MonthClosing {
  id: string;
  group_id: string;
  month: string;
  closed_at: string;
  closed_by: string | null;
  snapshot: MonthSnapshot;
  hash: string;
}
