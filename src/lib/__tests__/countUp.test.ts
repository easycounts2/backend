import { countAt, easeOut, shouldAnimateCount } from '../countUp';

describe('contador de saldo', () => {
  it('no anima si cambia el signo ni con diferencias pequeñas', () => {
    expect(shouldAnimateCount(2675, -500)).toBe(false);
    expect(shouldAnimateCount(-2675, 300)).toBe(false);
    expect(shouldAnimateCount(4500, 4550)).toBe(false);
    expect(shouldAnimateCount(4500, 4500)).toBe(false);
    expect(shouldAnimateCount(10.5, 900)).toBe(false);
  });

  it('anima desde cero y entre valores del mismo signo', () => {
    expect(shouldAnimateCount(0, 2675)).toBe(true);
    expect(shouldAnimateCount(0, -2675)).toBe(true);
    expect(shouldAnimateCount(-9000, -4500)).toBe(true);
  });

  it('los fotogramas son céntimos enteros, acotados y terminan exactos', () => {
    for (const [from, to] of [
      [0, 2675],
      [8420, 2807],
      [-9000, -4500],
    ]) {
      let prev = from;
      for (let i = 0; i <= 30; i++) {
        const v = countAt(from, to, i / 30);
        expect(Number.isInteger(v)).toBe(true);
        expect(Math.min(from, to) <= v && v <= Math.max(from, to)).toBe(true);
        // Monótono: nunca vuelve atrás.
        expect(to >= from ? v >= prev : v <= prev).toBe(true);
        prev = v;
      }
      expect(countAt(from, to, 1)).toBe(to);
    }
  });

  it('la curva está acotada', () => {
    expect(easeOut(-1)).toBe(0);
    expect(easeOut(2)).toBe(1);
  });
});
