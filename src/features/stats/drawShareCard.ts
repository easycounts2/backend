import type { ShareCardText } from './shareCard';

type Palette = { pino: string; alba: string; tinta: string; tiza: string };

/** Mínimo 2D que necesitamos del canvas; permite probarlo sin navegador. */
export interface Ctx2D {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textBaseline: CanvasTextBaseline;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  beginPath(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  fill(): void;
}

/** Los nombres con los que `_layout.tsx` carga la letra: «Onest» a secas no existe en el navegador. */
export const CARD_FONTS = { regular: 'Onest_400Regular', bold: 'Onest_700Bold' } as const;
const REGULAR = `${CARD_FONTS.regular}, system-ui, sans-serif`;
const BOLD = `${CARD_FONTS.bold}, system-ui, sans-serif`;

/** Dibuja la misma tarjeta que ShareCard: fondo Tiza, círculo partido, recuento en Pino y marca. */
export function drawShareCard(ctx: Ctx2D, text: ShareCardText, size: number, c: Palette) {
  const k = size / 320;
  const pad = 24 * k;
  ctx.fillStyle = c.tiza;
  ctx.fillRect(0, 0, size, size);
  ctx.textBaseline = 'top';

  ctx.fillStyle = c.tinta;
  ctx.font = `${15 * k}px ${REGULAR}`;
  ctx.fillText(text.month.charAt(0).toUpperCase() + text.month.slice(1), pad, pad + 10 * k);

  // Círculo partido: dos semicírculos con un hueco horizontal.
  const r = 20 * k;
  const cx = size - pad - r;
  const cy = pad + r;
  const gap = 2 * k;
  ctx.fillStyle = c.pino;
  ctx.beginPath();
  ctx.arc(cx, cy - gap / 2, r, Math.PI, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = c.alba;
  ctx.beginPath();
  ctx.arc(cx, cy + gap / 2, r, 0, Math.PI);
  ctx.fill();

  ctx.fillStyle = c.pino;
  ctx.font = `${28 * k}px ${BOLD}`;
  // Con muchos gastos («128 gastos aceptados») se encoge para no salirse del margen.
  const fit = Math.min(1, (size - 2 * pad) / Math.max(1, ctx.measureText(text.count).width));
  if (fit < 1) ctx.font = `${28 * k * fit}px ${BOLD}`;
  ctx.fillText(text.count, pad, 110 * k);

  ctx.fillStyle = c.tinta;
  ctx.font = `${16 * k}px ${REGULAR}`;
  text.top.forEach((line, i) => ctx.fillText(line, pad, (160 + i * 24) * k));

  ctx.font = `${14 * k}px ${REGULAR}`;
  ctx.fillText(text.closing, pad, size - pad - 44 * k);
  ctx.fillStyle = c.pino;
  ctx.font = `${16 * k}px ${BOLD}`;
  ctx.fillText(text.brand, pad, size - pad - 20 * k);
}
