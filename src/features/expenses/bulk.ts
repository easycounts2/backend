/** Aceptar varios gastos de una vez, cada uno con la versión que la persona ha visto. */
import { needsMyDecision } from './rules';
import type { Expense } from './types';

export const awaitingMe = (expenses: readonly Expense[], me: string | null | undefined) =>
  expenses.filter((e) => e.status === 'pending' && needsMyDecision(e, me));

export const myShare = (e: Expense, me: string | null | undefined) =>
  e.shares.find((s) => s.member_id === me)?.amount_cents ?? 0;

/**
 * De uno en uno, en orden: si uno falla (cambió mientras tanto, o se cayó la red) los demás siguen y ese
 * queda sin aceptar, con su motivo. Tras tres fallos seguidos se para: es la conexión, no el gasto.
 */
export async function acceptAll(
  expenses: readonly Expense[],
  accept: (e: Expense) => Promise<unknown>,
  onProgress: (done: number) => void = () => {},
): Promise<{ accepted: string[]; failed: { id: string; error: unknown }[] }> {
  const accepted: string[] = [];
  const failed: { id: string; error: unknown }[] = [];
  let streak = 0;
  for (const e of expenses) {
    if (streak === 3) break;
    try {
      await accept(e);
      accepted.push(e.id);
      streak = 0;
    } catch (error) {
      failed.push({ id: e.id, error });
      streak++;
    }
    onProgress(accepted.length + failed.length);
  }
  return { accepted, failed };
}
