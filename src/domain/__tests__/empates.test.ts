import { splitExpense } from '../split';

/** La misma regla que `private.repartir` en la base: mayor resto en enteros y, en empate, el orden recibido. */
function enEnteros(total: number, pesos: readonly number[]): number[] {
  const suma = pesos.reduce((a, b) => a + b, 0);
  const partes = pesos.map((p, i) => ({ i, cents: Math.floor((total * p) / suma), resto: (total * p) % suma }));
  let sobra = total - partes.reduce((a, p) => a + p.cents, 0);
  for (const p of [...partes].sort((a, b) => b.resto - a.resto || a.i - b.i)) if (sobra-- > 0) p.cents += 1;
  return partes.map((p) => p.cents);
}
const enLaApp = (total: number, pesos: readonly number[]) =>
  Object.values(splitExpense(total, { kind: 'shares', shares: Object.fromEntries(pesos.map((p, i) => [`p${i}`, p])) }));

describe('la app y la base dan el mismo céntimo a la misma persona', () => {
  it('en empate, el céntimo es de quien va primero aunque su parte sea mayor', () => {
    // 0,02 € en partes 4, 1 y 1: los tres restos son iguales (un tercio).
    expect(enLaApp(2, [4, 1, 1])).toEqual([2, 0, 0]);
  });

  it('en 30.000 repartos por partes y por porcentaje', () => {
    const pesos = [
      [4, 1, 1],
      [5, 2, 2],
      [7, 3, 1, 1],
      [4, 2, 2, 1],
      [1, 1, 1],
      [7000, 1000, 2000],
      [3334, 3333, 3333],
    ];
    const distintos: string[] = [];
    for (const p of pesos) {
      for (let total = 1; total <= 30_000; total += 7) {
        const [app, base] = [enLaApp(total, p).join(), enEnteros(total, p).join()];
        if (app !== base) distintos.push(`${total} entre ${p.join()}: ${app} y no ${base}`);
      }
    }
    expect(distintos.slice(0, 3)).toEqual([]);
  });
});
