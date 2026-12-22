import { convertCents, formatCents, parseAmount, sumCents } from '../money';

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12,50', 1250],
    ['12.50', 1250],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    ['0,05', 5],
    ['  45,99 € ', 4599],
    ['-3,20', -320],
  ])('"%s" → %i céntimos', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(['', 'abc', '12,345', '1,2,3,4,5', '€'])('rechaza "%s"', (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe('formatCents', () => {
  it('formatea en euros al estilo español', () => {
    expect(formatCents(123456)).toMatch(/^1\.234,56\s€$/);
    expect(formatCents(5)).toMatch(/0,05/);
  });

  it('rechaza importes con decimales', () => {
    expect(() => formatCents(1.5)).toThrow();
  });
});

describe('convertCents', () => {
  it('convierte con redondeo al céntimo', () => {
    expect(convertCents(1000, 0.9234)).toBe(923); // 10 USD → 9,23 €
    expect(convertCents(-1000, 0.9235)).toBe(-924);
  });
  it('rechaza tipos de cambio no válidos', () => {
    expect(() => convertCents(100, 0)).toThrow();
  });
});

describe('sumCents', () => {
  it('suma céntimos sin errores de coma flotante', () => {
    expect(sumCents([10, 20])).toBe(30);
  });
});
