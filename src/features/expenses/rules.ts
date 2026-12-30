/** Reglas puras de gastos y saldos (sin red), para pantallas y pruebas. */
import { simplifyDebts, type Transfer } from '@/domain';
import type { Member, MemberRole } from '@/features/groups/types';

import type { BalanceRow, Expense, Settlement } from './types';

export function netOf(balances: readonly BalanceRow[], memberId: string | null | undefined): number {
  if (!memberId) return 0;
  return balances.find((b) => b.member_id === memberId)?.net_cents ?? 0;
}

/** Pagos mínimos para dejar el grupo a cero (solo gastos aceptados, ya filtrados en el servidor). */
export function suggestedTransfers(balances: readonly BalanceRow[]): Transfer[] {
  const map = Object.fromEntries(balances.filter((b) => b.net_cents !== 0).map((b) => [b.member_id, b.net_cents]));
  return simplifyDebts(map);
}

/** Lo máximo que se puede registrar como pago de `from` a `to`: lo que debe uno y le deben al otro. */
export function maxSettlement(balances: readonly BalanceRow[], from: string, to: string): number {
  if (from === to) return 0;
  return Math.max(0, Math.min(-netOf(balances, from), netOf(balances, to)));
}

export function needsMyDecision(expense: Expense, meId: string | null | undefined): boolean {
  return !!meId && expense.approvals.some((a) => a.member_id === meId && a.decision === null);
}

/** ¿Quedó guardada mi decisión tal cual? Lo que decidió el plazo por mí, o lo contrario, no cuenta. */
export function decisionLanded(now: Expense, meId: string | null | undefined, sent: 'accepted' | 'rejected'): boolean {
  return !!meId && now.approvals.some((a) => a.member_id === meId && a.decision === sent && !a.by_silence);
}

export function waitingFor(expense: Expense, members: readonly Member[]): string[] {
  const names = new Map(members.map((m) => [m.id, m.display_name]));
  return expense.approvals
    .filter((a) => a.decision === null || a.decision === 'info')
    .map((a) => names.get(a.member_id) ?? '?');
}

export function canManageExpense(
  expense: Pick<Expense, 'created_by'>,
  userId: string | null | undefined,
  role: MemberRole | null | undefined,
): boolean {
  if (!role || role === 'observer') return false;
  return expense.created_by === userId || role === 'owner' || role === 'admin';
}

/** "21/12/2026" → "2026-12-21". Null si no es una fecha real o es futura. */
export function parseDateEs(
  input: string,
  today: Date = new Date(),
  opts: { allowFuture?: boolean } = {},
): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(input.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (!opts.allowFuture && iso > isoDate(today)) return null;
  if (y < 2000) return null;
  return iso;
}

/** "2026-12-21" → "21/12/2026". */
export function formatDateEs(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface BalanceLine {
  kind: 'expense' | 'settlement';
  id: string;
  date: string;
  /** Lo que este asiento suma (positivo) o resta (negativo) al saldo de la persona, en céntimos. */
  effect: number;
  /** Detalle para expresarlo en palabras: lo que pagó y lo que le tocaba, o el pago hecho/recibido. */
  paid: number;
  share: number;
  expense?: Pick<Expense, 'description' | 'category'>;
  counterpart?: string;
}

/**
 * «Ver cómo se calcula»: el saldo de una persona gasto a gasto, con la misma regla que el servidor
 * (solo gastos aceptados y pagos no anulados). La suma de `effect` es el saldo.
 */
export function explainBalance(
  expenses: readonly Expense[],
  settlements: readonly Settlement[],
  memberId: string,
): { lines: BalanceLine[]; total: number } {
  const lines: BalanceLine[] = [];
  for (const e of expenses) {
    if (e.status !== 'accepted') continue;
    const paid = e.payers.find((p) => p.member_id === memberId)?.amount_cents ?? 0;
    const share = e.shares.find((s) => s.member_id === memberId)?.amount_cents ?? 0;
    if (paid === 0 && share === 0) continue;
    lines.push({
      kind: 'expense',
      id: e.id,
      date: e.spent_at,
      effect: paid - share,
      paid,
      share,
      expense: { description: e.description, category: e.category },
    });
  }
  for (const s of settlements) {
    if (s.voided_at) continue;
    if (s.from_member === memberId) {
      lines.push({
        kind: 'settlement',
        id: s.id,
        date: s.settled_on,
        effect: s.amount_cents,
        paid: s.amount_cents,
        share: 0,
        counterpart: s.to_member,
      });
    } else if (s.to_member === memberId) {
      lines.push({
        kind: 'settlement',
        id: s.id,
        date: s.settled_on,
        effect: -s.amount_cents,
        paid: 0,
        share: s.amount_cents,
        counterpart: s.from_member,
      });
    }
  }
  lines.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { lines, total: lines.reduce((acc, l) => acc + l.effect, 0) };
}
