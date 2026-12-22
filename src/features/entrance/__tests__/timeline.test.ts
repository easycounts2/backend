import { FILM } from '../film';
import { CUES, fitSize, onPine, poseAt, secondOf, stageFor, TOTAL } from '../timeline';

const SCREENS = [
  [320, 568],
  [390, 844],
  [844, 390],
  [1280, 800],
  [2560, 1440],
];

describe('línea de tiempo de la entrada', () => {
  it('dura menos de 17 segundos y ninguna frase se sale', () => {
    expect(TOTAL).toBeLessThan(17000);
    for (const [from, to] of Object.values(CUES)) {
      expect(from).toBeLessThan(to);
      expect(to).toBeLessThanOrEqual(TOTAL + 1000);
    }
  });

  it.each(SCREENS)('sin saltos del círculo entre fotogramas (%i×%i)', (w, h) => {
    const stage = stageFor(w, h, 0, 0);
    const limit = Math.max(w, h) * 0.12;
    let before = poseAt(400, stage, false);
    for (let t = 416; t <= TOTAL; t += 16) {
      const p = poseAt(t, stage, false);
      for (const v of [p.cx, p.cy, p.k, p.gap, p.shift, p.rot]) expect(Number.isFinite(v)).toBe(true);
      expect(Math.abs(p.cx - before.cx)).toBeLessThan(limit);
      expect(Math.abs(p.cy - before.cy)).toBeLessThan(limit);
      expect(Math.abs(p.rot - before.rot)).toBeLessThan(12);
      before = p;
    }
  });

  it.each(SCREENS)('en la portada y al cerrar, el círculo cabe entero (%i×%i)', (w, h) => {
    const stage = stageFor(w, h, 0, 0);
    for (const p of [stage.cover, stage.end]) {
      const r = (stage.d * p.k) / 2;
      expect(p.cx - r).toBeGreaterThanOrEqual(0);
      expect(p.cx + r).toBeLessThanOrEqual(w);
      expect(p.cy - r).toBeGreaterThanOrEqual(0);
      expect(p.cy + r).toBeLessThanOrEqual(h);
    }
  });

  it('el segundo del salto va de 0 a 16, como en el catálogo', () => {
    expect(secondOf(0)).toBe(0);
    expect(secondOf(1999)).toBe(1);
    expect(secondOf(TOTAL)).toBe(16);
    expect(secondOf(1e9)).toBe(16);
  });

  it('«Saltar» es claro sobre verde y oscuro sobre crema', () => {
    expect(onPine(1000, 0)).toBe(0);
    expect(onPine(5000, 0)).toBe(1);
    expect(onPine(10000, 0)).toBe(0);
    expect(onPine(10000, 1)).toBe(1);
    expect(onPine(16000, 1)).toBe(0);
  });

  it('la letra nunca se pasa del ancho', () => {
    expect(fitSize(['easycounts.'], 342, 300) * 11 * 0.545).toBeLessThanOrEqual(343);
  });

  it('el último círculo de la película está dentro del encuadre', () => {
    expect(FILM.end.cx).toBeGreaterThan(FILM.end.d / 2);
    expect(FILM.end.cx + FILM.end.d / 2).toBeLessThan(1);
  });
});
