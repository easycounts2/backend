/**
 * Simplificar deudas: convierte los saldos en la lista más corta posible
 * de pagos "A paga X € a B" que deja a todo el mundo a cero.
 *
 * Algoritmo voraz: el que más debe paga al que más le deben, hasta acabar.
 * Produce como máximo n − 1 pagos y es determinista (empates por id).
 */
import { Cents } from './money';
import { Balances } from './balances';
import { MemberId } from './split';

export interface Transfer {
  from: MemberId;
  to: MemberId;
  amount: Cents;
}

export function simplifyDebts(balances: Balances): Transfer[] {
  const total = Object.values(balances).reduce((a, b) => a + b, 0);
  if (total !== 0) throw new Error(`Los saldos no cuadran: suman ${total} céntimos en vez de 0.`);

  const byAmountThenId = (a: [MemberId, Cents], b: [MemberId, Cents]) => b[1] - a[1] || a[0].localeCompare(b[0]);

  const creditors = Object.entries(balances)
    .filter(([, v]) => v > 0)
    .sort(byAmountThenId);
  const debtors = Object.entries(balances)
    .filter(([, v]) => v < 0)
    .map(([id, v]) => [id, -v] as [MemberId, Cents])
    .sort(byAmountThenId);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i][1], creditors[j][1]);
    transfers.push({ from: debtors[i][0], to: creditors[j][0], amount });
    debtors[i][1] -= amount;
    creditors[j][1] -= amount;
    if (debtors[i][1] === 0) i++;
    if (creditors[j][1] === 0) j++;
  }
  return transfers;
}
