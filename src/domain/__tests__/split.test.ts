import { splitExpense } from '../split';

const total = (s: Record<string, number>) => Object.values(s).reduce((a, b) => a + b, 0);

describe('splitExpense · a partes iguales', () => {
  it('reparte 10 € entre 3 sin perder céntimos', () => {
    const r = splitExpense(1000, { kind: 'equal', members: ['ana', 'luis', 'marta'] });
    expect(r).toEqual({ ana: 334, luis: 333, marta: 333 });
    expect(total(r)).toBe(1000);
  });

  it('ignora personas repetidas', () => {
    expect(splitExpense(100, { kind: 'equal', members: ['a', 'a', 'b'] })).toEqual({ a: 50, b: 50 });
  });

  it('funciona con importes negativos (devoluciones)', () => {
    const r = splitExpense(-1000, { kind: 'equal', members: ['a', 'b', 'c'] });
    expect(total(r)).toBe(-1000);
  });

  it('exige al menos una persona', () => {
    expect(() => splitExpense(100, { kind: 'equal', members: [] })).toThrow(/al menos una/);
  });
});

describe('splitExpense · porcentaje', () => {
  it('reparte 60/40 (pensión de coparentalidad)', () => {
    expect(splitExpense(18400, { kind: 'percent', basisPoints: { yo: 6000, laura: 4000 } })).toEqual({
      yo: 11040,
      laura: 7360,
    });
  });

  it('exige que sume 100 %', () => {
    expect(() => splitExpense(100, { kind: 'percent', basisPoints: { a: 5000, b: 4000 } })).toThrow(/100 %/);
  });

  it('cuadra con porcentajes que dejan restos', () => {
    const r = splitExpense(101, { kind: 'percent', basisPoints: { a: 3333, b: 3333, c: 3334 } });
    expect(total(r)).toBe(101);
  });
});

describe('splitExpense · por partes', () => {
  it('2 adultos y 1 niño (2:2:1)', () => {
    expect(splitExpense(5000, { kind: 'shares', shares: { a: 2, b: 2, nino: 1 } })).toEqual({
      a: 2000,
      b: 2000,
      nino: 1000,
    });
  });
});

describe('splitExpense · importes exactos', () => {
  it('acepta importes que cuadran', () => {
    expect(splitExpense(1000, { kind: 'exact', amounts: { a: 700, b: 300 } })).toEqual({ a: 700, b: 300 });
  });

  it('avisa de cuánto falta', () => {
    expect(() => splitExpense(1000, { kind: 'exact', amounts: { a: 700, b: 200 } })).toThrow(/Faltan o sobran 1/);
  });
});

describe('propiedad: la suma siempre cuadra', () => {
  it('en 2.000 repartos aleatorios', () => {
    let seed = 42;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let n = 0; n < 2000; n++) {
      const amount = Math.floor(rnd() * 1_000_000) - 100_000;
      const people = Array.from({ length: 1 + Math.floor(rnd() * 9) }, (_, i) => `p${i}`);
      const shares = Object.fromEntries(people.map((p) => [p, 1 + Math.floor(rnd() * 5)]));
      expect(total(splitExpense(amount, { kind: 'equal', members: people }))).toBe(amount);
      expect(total(splitExpense(amount, { kind: 'shares', shares }))).toBe(amount);
    }
  });
});
