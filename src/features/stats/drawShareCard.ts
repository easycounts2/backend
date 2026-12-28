import { barsBox } from '@/components/brand/geometry';
import { markShape } from '@/theme/tokens';

import type { ShareCardText } from './shareCard';

type Palette = { noche: string; cielo: string; papel: string };

/** Mínimo 2D que necesitamos del canvas; permite probarlo sin navegador. */
export interface Ctx2D {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textBaseline: CanvasTextBaseline;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  beginPath(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number, back?: boolean): void;
  fill(): void;
}

/** Los nombres con los que `_layout.tsx` carga la letra: «Onest» a secas no existe en el navegador. */
export const CARD_FONTS = { regular: 'Onest_400Regular', bold: 'Onest_700Bold' } as const;
const REGULAR = `${CARD_FONTS.regular}, system-ui, sans-serif`;
const BOLD = `${CARD_FONTS.bold}, system-ui, sans-serif`;

/** Dibuja la misma tarjeta que ShareCard: fondo Noche, símbolo invertido, recuento en Papel y marca. */
export function drawShareCard(ctx: Ctx2D, text: ShareCardText, size: number, c: Palette) {
  const k = size / 320;
  const pad = 24 * k;
  ctx.fillStyle = c.noche;
  ctx.fillRect(0, 0, size, size);
  ctx.textBaseline = 'top';

  ctx.fillStyle = c.papel;
  ctx.font = `${15 * k}px ${REGULAR}`;
  ctx.fillText(text.month.charAt(0).toUpperCase() + text.month.slice(1), pad, pad + 10 * k);

  // El símbolo: el anillo abierto y sus dos barras.
  const d = 56 * k;
  const [left, top, r] = [size - pad - d, pad, d / 2];
  const mouth = (markShape.logo.mouth * Math.PI) / 180;
  ctx.fillStyle = c.papel;
  ctx.beginPath();
  ctx.arc(left + r, top + r, r, mouth, -mouth);
  ctx.arc(left + r, top + r, r - markShape.logo.stroke * d, -mouth, mouth, true);
  ctx.fill();
  const bars = barsBox(d, markShape.logo);
  ctx.fillStyle = c.cielo;
  for (const y of [bars.top, bars.bottom]) {
    const cap = bars.h / 2;
    ctx.beginPath();
    ctx.arc(left + bars.x + cap, top + y + cap, cap, Math.PI / 2, -Math.PI / 2);
    ctx.arc(left + bars.x + bars.width - cap, top + y + cap, cap, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
  }

  ctx.fillStyle = c.papel;
  ctx.font = `${40 * k}px ${BOLD}`;
  // Con muchos gastos («128 gastos aceptados») se encoge para no salirse del margen.
  const fit = Math.min(1, (size - 2 * pad) / Math.max(1, ctx.measureText(text.count).width));
  if (fit < 1) ctx.font = `${40 * k * fit}px ${BOLD}`;
  ctx.fillText(text.count, pad, 104 * k);

  ctx.fillStyle = c.papel;
  ctx.font = `${16 * k}px ${REGULAR}`;
  text.top.forEach((line, i) => ctx.fillText(line, pad, (166 + i * 24) * k));

  ctx.font = `${14 * k}px ${REGULAR}`;
  ctx.fillText(text.closing, pad, size - pad - 44 * k);
  ctx.fillStyle = c.cielo;
  ctx.font = `${16 * k}px ${BOLD}`;
  ctx.fillText(text.brand, pad, size - pad - 20 * k);
}
