/**
 * Saldos de un grupo.
 *
 * Saldo de una persona = lo que ha pagado − lo que le toca.
 *   > 0 → le deben dinero
 *   < 0 → debe dinero
 * La suma de todos los saldos de un grupo es siempre 0.
 */
import { Cents } from './money';
import { MemberId, Split, splitExpense, SplitMode } from './split';

export interface ExpenseInput {
  id: string;
  /** Importe ya convertido a la divisa del grupo, en céntimos. */
  amount: Cents;
  /** Quién pagó y cuánto. Normalmente una sola persona. */
  paidBy: Readonly<Record<MemberId, Cents>>;
  split: SplitMode;
}

export interface SettlementInput {
  id: string;
  from: MemberId;
  to: MemberId;
  amount: Cents;
}

export type Balances = Record<MemberId, Cents>;

function add(target: Balances, id: MemberId, delta: Cents) {
  target[id] = (target[id] ?? 0) + delta;
}

export function computeBalances(
  expenses: readonly ExpenseInput[],
  settlements: readonly SettlementInput[] = [],
): Balances {
  const balances: Balances = {};

  for (const e of expenses) {
    const paidSum = Object.values(e.paidBy).reduce((a, b) => a + b, 0);
    if (paidSum !== e.amount) {
      throw new Error(`El gasto ${e.id} está mal: lo pagado (${paidSum}) no coincide con el total (${e.amount}).`);
    }
    for (const [id, paid] of Object.entries(e.paidBy)) add(balances, id, paid);
    const owed: Split = splitExpense(e.amount, e.split);
    for (const [id, share] of Object.entries(owed)) add(balances, id, -share);
  }

  for (const s of settlements) {
    if (s.amount <= 0) throw new Error(`La liquidación ${s.id} debe ser positiva.`);
    add(balances, s.from, s.amount);
    add(balances, s.to, -s.amount);
  }

  return balances;
}

type Part = { member_id: MemberId; amount_cents: Cents };

/** ¿Queda todo el mundo a cero con estos gastos ya repartidos y estos pagos? Sin gastos no se afirma nada. */
export function isSquare(
  expenses: readonly { payers: readonly Part[]; shares: readonly Part[] }[],
  settlements: readonly { from_member: MemberId; to_member: MemberId; amount_cents: Cents }[],
): boolean {
  if (!expenses.length) return false;
  const net: Balances = {};
  for (const e of expenses) {
    for (const p of e.payers) add(net, p.member_id, p.amount_cents);
    for (const s of e.shares) add(net, s.member_id, -s.amount_cents);
  }
  for (const s of settlements) {
    add(net, s.from_member, s.amount_cents);
    add(net, s.to_member, -s.amount_cents);
  }
  return Object.values(net).every((v) => v === 0);
}
