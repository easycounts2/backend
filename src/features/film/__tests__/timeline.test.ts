import {
  BLEED,
  coverRadius,
  FRAME,
  greetingName,
  isNewAccount,
  NAME,
  nameSize,
  skipSecond,
  stage,
  TIME,
} from '../timeline';

describe('el fotograma nunca se recorta ni se deforma', () => {
  it.each([
    [320, 568],
    [375, 667],
    [390, 844],
    [360, 800],
    [430, 932],
    [360, 840],
    [768, 1024],
    [1280, 800],
    [1920, 1080],
    [844, 390],
  ])('%i × %i', (w, h) => {
    const { s, x, y } = stage(w, h);
    expect(x).toBeGreaterThanOrEqual(-0.01);
    expect(y).toBeGreaterThanOrEqual(-0.01);
    expect(x * 2 + FRAME.w * s).toBeCloseTo(w);
    expect(y * 2 + FRAME.h * s).toBeCloseTo(h);
  });

  it('en móviles altos el margen del metraje llega a los bordes', () => {
    for (const [w, h] of [
      [390, 844],
      [430, 932],
      [360, 800],
    ]) {
      const { s, y } = stage(w, h);
      expect(BLEED * s).toBeGreaterThanOrEqual(y - 0.5);
    }
  });

  it('el círculo del saludo tapa hasta la esquina más lejana', () => {
    const { s, y } = stage(390, 844);
    const cy = y + 617 * s;
    expect(coverRadius(390, 844, s) * s).toBeGreaterThan(Math.hypot(195, Math.max(cy, 844 - cy)));
  });
});

describe('saludo', () => {
  it('usa el nombre corto entero y la primera palabra del largo', () => {
    expect(greetingName('  Ana  María ')).toBe('Ana María');
    expect(greetingName('Sergio de Santiago')).toBe('Sergio');
  });
  it('sin nombre, o con un email en su lugar, saluda sin nombre', () => {
    expect(greetingName('')).toBe('');
    expect(greetingName(null)).toBe('');
    expect(greetingName('ana@example.com')).toBe('');
  });
  it('encoge el nombre largo para que quepa, con un mínimo legible', () => {
    expect(nameSize(300)).toBe(NAME.size);
    const size = nameSize(1120);
    expect((1120 * size) / NAME.size).toBeCloseTo(NAME.max);
    expect(nameSize(9000)).toBe(NAME.min);
  });
});

it('el segundo del salto queda en la lista cerrada', () => {
  expect(skipSecond(1400)).toBe('1');
  expect(skipSecond(-5)).toBe('0');
  expect(skipSecond(99000)).toBe('20');
});

it('solo sale sola a cuentas recientes', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  expect(isNewAccount('2026-12-22T11:59:00Z', undefined, now)).toBe(true);
  expect(isNewAccount('2026-12-01T12:00:00Z', undefined, now)).toBe(false);
  expect(isNewAccount(undefined, undefined, now)).toBe(false);
});

it('toda la película, con el vuelo final, dura entre 12 y 14 s', () => {
  const total = TIME.greeting + TIME.zoom + TIME.footage + TIME.end + TIME.fly;
  expect(total).toBeGreaterThanOrEqual(12000);
  expect(total).toBeLessThanOrEqual(14000);
});
