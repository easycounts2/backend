/** Buscar y filtrar gastos de un grupo, ya cargados: funciona igual sin conexión. */
import { categoryLabel, type CategoryId } from './categories';
import type { Expense, ExpenseStatus } from './types';

export interface ExpenseFilter {
  text: string;
  /** Quien lo pagó o tiene parte en él. */
  person: string | null;
  category: CategoryId | null;
  status: ExpenseStatus | null;
  /** Mes AAAA-MM. */
  month: string | null;
}

export const NO_FILTER: ExpenseFilter = { text: '', person: null, category: null, status: null, month: null };

/** Sin mayúsculas ni tildes: «cafe» encuentra «Café». */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Lo que se escribe se busca en el concepto, la nota y la categoría; un número, también en el importe. */
function matches(e: Expense, words: readonly string[]): boolean {
  const cents = String(e.amount_cents).padStart(3, '0');
  const amount = `${cents.slice(0, -2)}.${cents.slice(-2)}`;
  const hay = plain([e.description, e.note ?? '', categoryLabel(e.category)].join(' '));
  return words.every((w) => {
    if (hay.includes(w)) return true;
    const n = w.replace(',', '.').replace(/€$/, '');
    if (!/^\d+(\.\d{1,2})?$/.test(n)) return false;
    return n.includes('.') ? amount.startsWith(n) : amount.split('.')[0] === n;
  });
}

export function findExpenses(expenses: readonly Expense[], f: ExpenseFilter): Expense[] {
  const words = plain(f.text).split(/\s+/).filter(Boolean);
  return expenses
    .filter(
      (e) =>
        (!f.person || [...e.payers, ...e.shares].some((p) => p.member_id === f.person && p.amount_cents !== 0)) &&
        (!f.category || (e.category ?? 'otros') === f.category) &&
        (!f.status || e.status === f.status) &&
        (!f.month || e.spent_at.startsWith(f.month)) &&
        matches(e, words),
    )
    .sort((a, b) => (a.spent_at < b.spent_at ? 1 : a.spent_at > b.spent_at ? -1 : 0));
}

/** Los meses con gastos, del más reciente al más antiguo. */
export const monthsOf = (expenses: readonly Expense[]) =>
  [...new Set(expenses.map((e) => e.spent_at.slice(0, 7)))].sort().reverse();
