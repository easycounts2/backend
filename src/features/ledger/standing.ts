/**
 * Cómo estás en un grupo y por qué. Solo lee lo que ya ha calculado el servidor y lo ordena para enseñarlo:
 * ningún importe de aquí se guarda ni se cobra.
 */
import { needsMyDecision, netOf } from '@/features/expenses/rules';
import type { BalanceRow, Expense, Settlement } from '@/features/expenses/types';

import { totalsByCurrency } from './totals';

/**
 * Las dos barras de la marca como medidor: lo que has puesto (con los pagos ya hechos) y lo que te toca. La
 * diferencia es siempre tu saldo, así que al saldar quedan iguales: «=».
 */
export function meterOf(row: BalanceRow | undefined): { put: number; due: number } | null {
  if (!row) return null;
  const put = row.paid_cents + row.settled_cents;
  // Si te han pasado más de lo que pusiste, no hay barra negativa: lo que sobra se suma a lo que te toca.
  const over = Math.min(0, put);
  const m = { put: put - over, due: row.owed_cents - over };
  return m.put || m.due ? m : null;
}

/** Lo que un gasto mueve en el saldo de una persona. Null si no participa. Lo no aceptado todavía no mueve nada. */
export function impactOf(e: Expense, me: string | null | undefined): number | null {
  const paid = e.payers.filter((p) => p.member_id === me);
  const share = e.shares.filter((s) => s.member_id === me);
  if (!me || !(paid.length || share.length)) return null;
  if (e.status !== 'accepted') return 0;
  const sum = (xs: readonly { amount_cents: number }[]) => xs.reduce((a, x) => a + x.amount_cents, 0);
  return sum(paid) - sum(share);
}

/** Lo que un pago mueve en el saldo de una persona: pagar acerca a cero desde abajo; cobrar, desde arriba. */
export const settlementImpact = (s: Settlement, me: string | null | undefined): number =>
  s.voided_at ? 0 : s.from_member === me ? s.amount_cents : s.to_member === me ? -s.amount_cents : 0;

export type Entry =
  | { kind: 'expense'; id: string; date: string; at: string; impact: number | null; expense: Expense }
  | { kind: 'payment'; id: string; date: string; at: string; impact: number | null; payment: Settlement };

export interface Month {
  /** AAAA-MM-01 */
  month: string;
  /** Lo aceptado ese mes entre todos. */
  spent: number;
  /** Lo que ese mes ha movido tu saldo. */
  moved: number;
  entries: Entry[];
}

/** Gastos y pagos por meses, lo último primero. Con `mine`, solo lo que te afecta: sus sumas dan justo tu saldo. */
export function statement(
  expenses: readonly Expense[],
  payments: readonly Settlement[],
  me: string | null | undefined,
  mine: boolean,
): Month[] {
  const entries: Entry[] = [
    ...expenses.map((e) => ({
      kind: 'expense' as const,
      id: e.id,
      date: e.spent_at,
      at: e.created_at,
      impact: impactOf(e, me),
      expense: e,
    })),
    ...payments
      .filter((s) => !s.voided_at)
      .map((s) => ({
        kind: 'payment' as const,
        id: s.id,
        date: s.settled_on,
        at: s.created_at,
        impact: s.from_member === me || s.to_member === me ? settlementImpact(s, me) : null,
        payment: s,
      })),
  ]
    .filter((x) => !mine || (x.impact !== null && !(x.kind === 'expense' && x.expense.status === 'rejected')))
    .sort((a, b) => (a.date === b.date ? b.at.localeCompare(a.at) : a.date < b.date ? 1 : -1));
  const out: Month[] = [];
  for (const x of entries) {
    const month = `${x.date.slice(0, 7)}-01`;
    let last = out.at(-1);
    if (last?.month !== month) out.push((last = { month, spent: 0, moved: 0, entries: [] }));
    last.entries.push(x);
    last.moved += x.impact ?? 0;
    if (x.kind === 'expense' && x.expense.status === 'accepted') last.spent += x.expense.amount_cents;
  }
  return out;
}

/** Los primeros `n` apuntes sin perder de vista el total de cada mes, que es el del mes entero. */
export function firstEntries(months: readonly Month[], n: number): Month[] {
  const out: Month[] = [];
  let left = n;
  for (const m of months) {
    if (left <= 0) break;
    out.push({ ...m, entries: m.entries.slice(0, left) });
    left -= m.entries.length;
  }
  return out;
}

/** Cuántas personas han puesto ya lo suyo: las que no tienen nada pendiente de pagar. */
export function paidUp(balances: readonly BalanceRow[], people: readonly string[]): { done: number; of: number } {
  return { done: people.filter((id) => netOf(balances, id) >= 0).length, of: people.length };
}

export interface NetTotal {
  currency: string;
  net: number;
  inFavor: number;
  toPay: number;
}

/** Tu saldo entre todos los grupos, sin mezclar divisas. Primero la divisa en la que más se mueve. */
export const netTotals = (rows: readonly { currency: string; net: number }[]): NetTotal[] =>
  totalsByCurrency(rows)
    .map((x) => ({ ...x, net: x.inFavor - x.toPay }))
    .sort((a, b) => b.inFavor + b.toPay - (a.inFavor + a.toPay) || a.currency.localeCompare(b.currency));

/** ¿Está todo cerrado de verdad? Nadie debe nada y no queda ningún gasto por decidir. */
export const allSquare = (balances: readonly BalanceRow[], expenses: readonly Expense[]) =>
  balances.length > 0 &&
  balances.every((b) => b.net_cents === 0) &&
  !expenses.some((e) => e.status === 'pending' || e.status === 'disputed');

export const waitingForMe = (expenses: readonly Expense[], me: string | null | undefined) =>
  expenses.filter((e) => e.status === 'pending' && needsMyDecision(e, me)).length;
