import { drawShareCard, type Ctx2D } from '../drawShareCard';
import { shareCardAlt, shareCardText } from '../shareCard';
import { shareableSummary, type MonthStats } from '../stats';

const palette = { pino: '#1F5442', alba: '#F2A25C', tinta: '#14201B', tiza: '#FAFAF7' };

function fakeCtx() {
  const texts: string[] = [];
  const fills: string[] = [];
  const fonts: string[] = [];
  const ctx: Ctx2D = {
    fillStyle: '',
    font: '',
    textBaseline: 'top',
    fillRect: () => fills.push(String(ctx.fillStyle)),
    fillText: (t) => {
      texts.push(t);
      fonts.push(ctx.font);
    },
    measureText: (t) => ({ width: t.length * parseFloat(ctx.font) * 0.6 }),
    beginPath: () => {},
    arc: () => {},
    fill: () => fills.push(String(ctx.fillStyle)),
  };
  return { ctx, texts, fills, fonts };
}

const stats = {
  month: '2026-12-01',
  count: 7,
  totalCents: 41230,
  byCategory: [
    { category: 'food', cents: 20000, percent: 49 },
    { category: 'home', cents: 15000, percent: 36 },
    { category: 'transport', cents: 6230, percent: 15 },
  ],
  paidBy: { a: 41230 },
} as unknown as MonthStats;

describe('tarjeta para compartir', () => {
  it('no lleva importes ni nombres', () => {
    const text = shareCardText(shareableSummary(stats, true));
    const all = JSON.stringify(text);
    expect(all).not.toMatch(/412|€|200|150/);
    expect(text.count).toMatch(/7/);
    expect(text.top).toHaveLength(3);
    expect(shareCardAlt(text)).toContain(text.closing);
  });

  it('el recuento cabe en la tarjeta y usa la letra de la marca', () => {
    const text = shareCardText(shareableSummary({ ...stats, count: 1280 }, false));
    const { ctx, texts, fonts } = fakeCtx();
    drawShareCard(ctx, text, 1080, palette);
    const font = fonts[texts.indexOf(text.count)];
    expect(text.count.length * parseFloat(font) * 0.6).toBeLessThanOrEqual(1080 - 2 * 81 + 0.01);
    expect(fonts.every((f) => /Onest_(400Regular|700Bold)/.test(f))).toBe(true);
  });

  it('el canvas dibuja todos los textos con los colores de marca', () => {
    const text = shareCardText(shareableSummary(stats, false));
    const { ctx, texts, fills } = fakeCtx();
    drawShareCard(ctx, text, 1080, palette);
    expect(texts).toEqual(expect.arrayContaining([text.count, ...text.top, text.closing, 'easycounts']));
    expect(fills[0]).toBe(palette.tiza);
    expect(fills).toEqual(expect.arrayContaining([palette.pino, palette.alba]));
  });
});
