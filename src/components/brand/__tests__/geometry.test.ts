import { chordHeight, pendingGap, segmentArea, shareFraction } from '../geometry';

describe('chordHeight', () => {
  it('50 % es el centro, como el logo', () => {
    expect(chordHeight(100, 0.5)).toBeCloseTo(50, 6);
  });
  it('el área de cada mitad es exactamente su parte', () => {
    for (const f of [0.01, 0.1, 0.3, 0.7, 0.9, 0.99]) {
      const h = chordHeight(200, f);
      expect(segmentArea(100, h) / (Math.PI * 100 * 100)).toBeCloseTo(f, 6);
    }
  });
  it('extremos y valores raros', () => {
    expect(chordHeight(80, 0)).toBe(0);
    expect(chordHeight(80, 1)).toBe(80);
    expect(chordHeight(80, Number.NaN)).toBeCloseTo(40, 6);
    expect(chordHeight(80, 2)).toBe(80);
  });
  it('es simétrico', () => {
    expect(chordHeight(100, 0.3) + chordHeight(100, 0.7)).toBeCloseTo(100, 6);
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
