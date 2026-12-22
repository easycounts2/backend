/**
 * Demo sin registro (prompt, 4.1): un piso de ejemplo con datos inventados, siempre marcados como tales.
 * Usa las mismas reglas de dinero que la app (src/domain): reparto al céntimo, solo cuentan los gastos
 * aceptados y los pagos sugeridos son los mínimos.
 */
import { computeBalances, simplifyDebts, type Balances, type Cents, type Transfer } from '@/domain';

export type DemoMember = 'me' | 'lucia' | 'marco';
export const DEMO_MEMBERS: DemoMember[] = ['me', 'lucia', 'marco'];

export interface DemoExpense {
  id: string;
  key: 'dinner' | 'groceries' | 'internet' | 'cleaning';
  amount: Cents;
  paidBy: DemoMember;
  /** Pendiente = aún no cuenta en los saldos. */
  status: 'accepted' | 'pending';
  /** Quién falta por aceptar, si está pendiente. */
  waitingFor?: DemoMember;
}

export const DEMO_EXPENSES: DemoExpense[] = [
  // Primero lo que falta por aceptar, como en la lista de un grupo.
  { id: 'd4', key: 'cleaning', amount: 4500, paidBy: 'me', status: 'pending', waitingFor: 'lucia' },
  { id: 'd1', key: 'dinner', amount: 8420, paidBy: 'me', status: 'accepted' },
  { id: 'd2', key: 'groceries', amount: 9000, paidBy: 'lucia', status: 'accepted' },
  { id: 'd3', key: 'internet', amount: 3999, paidBy: 'marco', status: 'accepted' },
];

export interface DemoSummary {
  balances: Balances;
  transfers: Transfer[];
  pendingTotal: Cents;
}

/** Acepta en la demo un gasto pendiente (simulación local, nunca se guarda). */
export function acceptDemo(expenses: readonly DemoExpense[], id: string): DemoExpense[] {
  return expenses.map((e) => (e.id === id ? { ...e, status: 'accepted' as const, waitingFor: undefined } : e));
}

/**
 * Saldos de la demo con los pagos ya apuntados (`paid`): quien paga sube, quien cobra baja.
 * Los pagos sugeridos se recalculan sobre lo que queda.
 */
export function demoSummary(
  expenses: readonly DemoExpense[] = DEMO_EXPENSES,
  paid: readonly Transfer[] = [],
): DemoSummary {
  const accepted = expenses.filter((e) => e.status === 'accepted');
  const balances = computeBalances(
    accepted.map((e) => ({
      id: e.id,
      amount: e.amount,
      paidBy: { [e.paidBy]: e.amount },
      split: { kind: 'equal' as const, members: DEMO_MEMBERS },
    })),
  );
  for (const m of DEMO_MEMBERS) balances[m] = balances[m] ?? 0;
  for (const p of paid) {
    balances[p.from] += p.amount;
    balances[p.to] -= p.amount;
  }
  const pendingTotal = expenses.filter((e) => e.status === 'pending').reduce((a, e) => a + e.amount, 0);
  return { balances, transfers: simplifyDebts(balances), pendingTotal };
}
