/** Lo tuyo en todos los grupos: por divisa, sin mezclar ni compensar lo que te deben con lo que debes. */
export interface CurrencyTotal {
  currency: string;
  inFavor: number;
  toPay: number;
}

export function totalsByCurrency(rows: readonly { currency: string; net: number }[]): CurrencyTotal[] {
  const by = new Map<string, CurrencyTotal>();
  for (const { currency, net } of rows) {
    const was = by.get(currency) ?? { currency, inFavor: 0, toPay: 0 };
    by.set(currency, { ...was, inFavor: was.inFavor + Math.max(net, 0), toPay: was.toPay + Math.max(-net, 0) });
  }
  return [...by.values()].filter((x) => x.inFavor || x.toPay);
}
