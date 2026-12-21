import { pendingGap } from './geometry';

/**
 * Estado del grupo dibujado con el círculo partido, a partir de datos reales:
 *   apart → qué parte del gasto está pendiente de aceptar (las mitades se separan).
 *   shift → cuánto falta por liquidar frente a lo gastado (las mitades se desalinean).
 * Al día y sin pendientes → el logo, quieto. Nunca compara personas entre sí.
 */
export function groupCircleState(
  balances: readonly { net_cents: number }[],
  expenses: readonly { amount_cents: number; status: string; deleted_at?: string | null }[],
): { apart: number; shift: number; square: boolean; pending: number } {
  const live = expenses.filter((e) => !e.deleted_at && e.status !== 'rejected');
  const total = live.reduce((s, e) => s + e.amount_cents, 0);
  const pendingList = live.filter((e) => e.status === 'pending' || e.status === 'disputed');
  const pendingCents = pendingList.reduce((s, e) => s + e.amount_cents, 0);
  const owed = balances.reduce((s, b) => s + (b.net_cents > 0 ? b.net_cents : 0), 0);
  const accepted = total - pendingCents;
  return {
    apart: pendingGap(pendingCents, total),
    shift: pendingGap(owed, accepted),
    square: owed === 0,
    pending: pendingList.length,
  };
}
