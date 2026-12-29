import { step } from '@/theme/tokens';

import { pendingGap } from './geometry';

/**
 * Estado del grupo dibujado con el símbolo, a partir de datos reales:
 *   apart → qué parte del gasto está pendiente de aceptar (la barra de abajo sale, en claro).
 *   shift → cuánto falta por liquidar frente a lo gastado (la de arriba se corre).
 * Al día y sin pendientes → el logo, quieto. Nunca compara personas entre sí.
 */
export function groupMarkState(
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

/** Cuánto se corre la barra en la lista: se nota sin acercarse al texto de al lado. */
const OFF = 0.7;

/**
 * El símbolo de un grupo en la lista: solo dice cómo estás tú, por el signo de tu saldo.
 *   Te deben → la barra de arriba, corrida, en dos azules pastel. Debes → la de abajo, corrida y en amarillo pastel.
 *   A cero, o sin saber el saldo → el logo, tal cual.
 * Las dos se corren la misma distancia: el color nunca va solo.
 */
export function balanceMark(
  net: number,
  colors: { balanceTop: string; balanceLow: string; owe: string },
): { apart: number; shift: number; bar?: string; low?: string } {
  if (net > 0)
    return { apart: 0, shift: (OFF * step.apart) / step.shift, bar: colors.balanceTop, low: colors.balanceLow };
  if (net < 0) return { apart: OFF, shift: 0, bar: colors.balanceTop, low: colors.owe };
  return { apart: 0, shift: 0 };
}
