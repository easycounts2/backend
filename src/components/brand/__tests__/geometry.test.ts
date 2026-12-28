import { markShape } from '@/theme/tokens';

import { barDrawn, barLengths, barsBox, innerChord, pendingGap, ringPath, shareFraction } from '../geometry';

describe('el símbolo es el del logo definitivo', () => {
  it('anillo: los mismos puntos que el SVG del Drive (caja de 42, desplazada 3 y 5)', () => {
    const [x, y] = [3, 5];
    const nums = ringPath(42, markShape.logo)
      .match(/-?[\d.]+/g)!
      .map(Number);
    expect(nums[0] + x).toBeCloseTo(35.74, 1);
    expect(nums[1] + y).toBeCloseTo(8.59, 1);
    expect(nums[2]).toBeCloseTo(21, 3);
    expect(nums[9] + x).toBeCloseTo(31.55, 1);
    expect(nums[10] + y).toBeCloseTo(37.19, 1);
    expect(nums[11]).toBeCloseTo(13.5, 3);
  });
  it('barras: 25 × 6, a 13 y 23 de arriba, a ras del anillo', () => {
    const b = barsBox(42, markShape.logo);
    expect([b.x, b.width, b.h, b.top, b.bottom].map((v) => Number(v.toFixed(6)))).toEqual([17, 25, 6, 13, 23]);
  });
});

describe('barLengths', () => {
  it('a partes iguales, dos barras iguales', () => {
    expect(barLengths(0.5)).toEqual({ top: 1, bottom: 1 });
  });
  it('la relación entre las dos es exactamente la del reparto', () => {
    for (const f of [0.01, 0.1, 0.3, 0.7, 0.9, 0.99]) {
      const { top, bottom } = barLengths(f);
      expect(top / (top + bottom)).toBeCloseTo(f, 9);
      expect(Math.max(top, bottom)).toBe(1);
    }
  });
  it('extremos y valores raros', () => {
    expect(barLengths(0)).toEqual({ top: 0, bottom: 1 });
    expect(barLengths(1)).toEqual({ top: 1, bottom: 0 });
    expect(barLengths(Number.NaN)).toEqual({ top: 1, bottom: 1 });
    expect(barLengths(2)).toEqual({ top: 1, bottom: 0 });
  });
});

describe('innerChord', () => {
  it('en el centro es el radio interior y fuera del hueco, nada', () => {
    expect(innerChord(100, 0.1, 50)).toBeCloseTo(40, 6);
    expect(innerChord(100, 0.1, 5)).toBe(0);
  });
});

describe('shareFraction y pendingGap', () => {
  it('fracción de céntimos acotada', () => {
    expect(shareFraction(2807, 8420)).toBeCloseTo(0.3334, 3);
    expect(shareFraction(5, 0)).toBe(0.5);
    expect(shareFraction(-5, 100)).toBe(0);
  });
  it('al día no separa; lo pendiente separa con raíz', () => {
    expect(pendingGap(0, 1000)).toBe(0);
    expect(pendingGap(250, 1000)).toBeCloseTo(0.5, 6);
    expect(pendingGap(2000, 1000)).toBe(1);
    expect(pendingGap(10, 0)).toBe(1);
  });
});

describe('barDrawn', () => {
  it('mide siempre el largo exacto, también cuando acaba en punto', () => {
    for (const length of [0, 0.02, 0.1, 0.2, 0.5, 1]) {
      const { x, scale } = barDrawn(length, 200, 40);
      expect((200 + x) * scale).toBeCloseTo(length * 200, 6);
    }
  });
});
