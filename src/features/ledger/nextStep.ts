import { needsMyDecision, suggestedTransfers } from '@/features/expenses/rules';
import type { BalanceRow, Expense } from '@/features/expenses/types';

/**
 * Lo único que toca hacer ahora en un grupo. Es lo que ocupa la mitad melocotón del círculo:
 *   decide  → un gasto espera tu visto bueno (primero, porque hasta entonces el saldo no está completo)
 *   settle  → un pago tuyo o hacia ti deja la cuenta más cerca de cero
 *   waiting → el visto bueno le toca a otra persona
 *   others  → faltan pagos, pero ninguno es tuyo
 *   square  → nadie debe nada
 *   empty   → aún no hay gastos
 * Solo lee: no calcula importes nuevos ni decide nada por nadie.
 */
export type NextStep =
  | { kind: 'decide'; expense: Expense; more: number }
  | { kind: 'settle'; from: string; to: string; cents: number; iPay: boolean }
  | { kind: 'waiting'; expense: Expense }
  | { kind: 'others' }
  | { kind: 'square' }
  | { kind: 'empty' };

export function nextStep(expenses: readonly Expense[], balances: readonly BalanceRow[], me?: string | null): NextStep {
  const live = expenses.filter((e) => e.status !== 'rejected');
  if (live.length === 0) return { kind: 'empty' };
  const mine = live.filter((e) => e.status === 'pending' && needsMyDecision(e, me));
  if (mine.length) return { kind: 'decide', expense: mine[0], more: mine.length - 1 };
  const transfers = suggestedTransfers(balances);
  const own = transfers.find((x) => x.from === me) ?? transfers.find((x) => x.to === me);
  if (own) return { kind: 'settle', from: own.from, to: own.to, cents: own.amount, iPay: own.from === me };
  const waiting = live.find((e) => e.status === 'pending' || e.status === 'disputed');
  if (waiting) return { kind: 'waiting', expense: waiting };
  return transfers.length ? { kind: 'others' } : { kind: 'square' };
}
