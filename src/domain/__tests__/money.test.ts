import {
  centsToInput,
  convertCents,
  formatCents,
  localizeDecimal,
  parseAmount,
  setMoneyLocale,
  sumCents,
} from '../money';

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

describe('formato inglés', () => {
  it('enseña los importes con el símbolo delante y punto decimal', () => {
    expect(formatCents(123456, 'EUR', 'en-GB')).toBe('€1,234.56');
    expect(formatCents(-500, 'EUR', 'en-GB')).toBe('-€5.00');
  });

  it('las tres cifras tras un separador se leen según el idioma y lo ambiguo se rechaza', () => {
    expect(parseAmount('1,234', 'en-GB')).toBe(123400);
    expect(parseAmount('12.345', 'en-GB')).toBeNull();
    expect(parseAmount('1.234', 'es-ES')).toBe(123400);
    expect(parseAmount('12,345', 'es-ES')).toBeNull();
  });

  it.each(['es-ES', 'en-GB'] as const)('lo que se enseña y lo que se rellena se vuelve a leer igual (%s)', (l) => {
    for (const c of [0, 5, 50, 999, 8420, 123456, 100000000]) {
      expect(parseAmount(centsToInput(c, l), l)).toBe(c);
      expect(parseAmount(formatCents(c, 'EUR', l), l)).toBe(c);
    }
  });

  it('el idioma fijado al arrancar manda en todas las funciones', () => {
    setMoneyLocale('en-GB');
    try {
      expect(formatCents(1250)).toBe('€12.50');
      expect(centsToInput(1250)).toBe('12.50');
      expect(localizeDecimal('1.0842')).toBe('1.0842');
      expect(parseAmount('1,234')).toBe(123400);
    } finally {
      setMoneyLocale('es-ES');
    }
    expect(centsToInput(1250)).toBe('12,50');
    expect(localizeDecimal('1.0842')).toBe('1,0842');
  });
});
