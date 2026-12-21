/**
 * Reglas de aprobación en la app: la misma elección que hace el servidor (private.match_rule),
 * para enseñar antes de guardar qué pasará con un gasto. El servidor sigue siendo quien decide.
 */
import type { Member } from '@/features/groups/types';

import type { ApprovalMode, ApprovalRule, Expense } from './types';

/** Primero la regla de su categoría, después la general; dentro, la de umbral más bajo que lo cubre. */
export function matchRule(
  rules: readonly ApprovalRule[],
  category: string | null,
  amountCents: number,
): ApprovalRule | null {
  const abs = Math.abs(amountCents);
  const fits = rules.filter(
    (r) =>
      (r.category === null || r.category === category) && (r.max_amount_cents === null || abs <= r.max_amount_cents),
  );
  fits.sort((a, b) => {
    if ((a.category === null) !== (b.category === null)) return a.category === null ? 1 : -1;
    if (a.max_amount_cents !== b.max_amount_cents) {
      if (a.max_amount_cents === null) return 1;
      if (b.max_amount_cents === null) return -1;
      return a.max_amount_cents - b.max_amount_cents;
    }
    return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0;
  });
  return fits[0] ?? null;
}

/** Modo que tendrá un gasto nuevo (sin preaprobación ni disputa previa). */
export function expectedMode(
  rules: readonly ApprovalRule[],
  category: string | null,
  amountCents: number,
  autoAccept: boolean,
): ApprovalMode {
  const r = matchRule(rules, category, amountCents);
  if (r) return r.mode;
  return autoAccept ? 'preapproved' : 'ask';
}

/** Puedo disputarlo si ya cuenta, participo (pago o me toca) y no lo apunté yo. */
export function canDispute(expense: Expense, meId: string | null | undefined, userId: string | null | undefined) {
  if (!meId || !userId || expense.status !== 'accepted' || expense.created_by === userId) return false;
  return (
    expense.payers.some((p) => p.member_id === meId && p.amount_cents !== 0) ||
    expense.shares.some((s) => s.member_id === meId && s.amount_cents !== 0)
  );
}

/** Hay preguntas sin responder (alguien pidió información). */
export const hasOpenQuestion = (expense: Expense) => expense.approvals.some((a) => a.decision === 'info');

/** Personas con cuenta que aún no han aceptado el silencio pactado (vacío = activo). */
export function silenceMissing(members: readonly Member[], agreed: readonly string[]): Member[] {
  return members.filter((m) => m.user_id && !m.left_at && m.role !== 'observer' && !agreed.includes(m.id));
}
