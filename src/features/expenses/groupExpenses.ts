import { needsMyDecision } from './rules';
import type { Expense } from './types';

export interface ExpenseBlock {
  /** `mine` = lo que espera tu decisión; si no, el primer día del mes (2026-12-01). */
  key: 'mine' | string;
  expenses: Expense[];
}

/**
 * El índice de gastos en bloques: primero lo que te toca decidir, luego mes a mes, del más
 * reciente al más antiguo. Un gasto sale una sola vez. Con `limit`, los primeros de la lista ya
 * ordenada, para que lo que se ve plegado sea el principio de lo que se ve entero.
 */
export function groupExpenses(expenses: readonly Expense[], me?: string | null, limit = Infinity): ExpenseBlock[] {
  const mine = expenses.filter((e) => needsMyDecision(e, me));
  const rest = expenses
    .filter((e) => !needsMyDecision(e, me))
    .sort((a, b) => (a.spent_at < b.spent_at ? 1 : a.spent_at > b.spent_at ? -1 : 0));
  const blocks = new Map<string, Expense[]>();
  [...mine.map((e) => ['mine', e] as const), ...rest.map((e) => [`${e.spent_at.slice(0, 7)}-01`, e] as const)]
    .slice(0, limit)
    .forEach(([key, e]) => blocks.set(key, [...(blocks.get(key) ?? []), e]));
  return [...blocks].map(([key, list]) => ({ key, expenses: list }));
}
