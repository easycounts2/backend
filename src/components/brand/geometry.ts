import type { MarkShape } from '@/theme/tokens';

/**
 * Geometría del símbolo: un anillo abierto («C») con dos barras dentro («=»). Las barras miden lo
 * que cada parte: la mayor llega entera y la otra es exactamente su proporción. Iguales = «=».
 * Puro y sin dependencias para poder probarlo.
 */

/** Trazado del anillo abierto, con el corte recto hacia el centro, en una caja de lado `d`. */
export function ringPath(d: number, shape: Pick<MarkShape, 'stroke' | 'mouth'>): string {
  const [R, r, c] = [d / 2, d / 2 - shape.stroke * d, d / 2];
  const a = (shape.mouth * Math.PI) / 180;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const n = (v: number) => Number(v.toFixed(3));
  return (
    `M${n(c + R * cos)} ${n(c - R * sin)}A${n(R)} ${n(R)} 0 1 0 ${n(c + R * cos)} ${n(c + R * sin)}` +
    `L${n(c + r * cos)} ${n(c + r * sin)}A${n(r)} ${n(r)} 0 1 1 ${n(c + r * cos)} ${n(c - r * sin)}Z`
  );
}

/** Dónde van las barras en un anillo de diámetro `d`. Terminan a ras del anillo, como en el logo. */
export function barsBox(d: number, shape: MarkShape) {
  const h = shape.bar * d;
  const gap = shape.gap * d;
  const top = (d - 2 * h - gap) / 2;
  return { x: shape.x * d, width: d - shape.x * d, h, gap, top, bottom: top + h + gap };
}

/** Largo de cada barra, 0..1. La mayor mide 1; la otra, su proporción exacta frente a ella. */
export function barLengths(fraction: number): { top: number; bottom: number } {
  'worklet';
  const f = Math.min(Math.max(Number.isFinite(fraction) ? fraction : 0.5, 0), 1);
  return f >= 0.5 ? { top: 1, bottom: (1 - f) / f } : { top: f / (1 - f), bottom: 1 };
}

/** Cómo se dibuja un largo en una barra de `width`×`h`: cuánto se desliza y, si es menor que su alto, cuánto encoge. */
export function barDrawn(length: number, width: number, h: number): { x: number; scale: number } {
  'worklet';
  const long = Math.min(1, Math.max(0, length)) * width;
  return { x: Math.max(long, h) - width, scale: Math.min(1, long / h) };
}

/** Media anchura del hueco del anillo a la altura `y`, medida desde arriba. */
export function innerChord(d: number, stroke: number, y: number): number {
  const r = d / 2 - stroke * d;
  const dy = y - d / 2;
  return Math.sqrt(Math.max(0, r * r - dy * dy));
}

/**
 * Fracción de arriba a partir de céntimos (lo de una parte frente al total). Sin total, 0,5.
 * Solo para dibujar: el dinero se calcula siempre en src/domain.
 */
export function shareFraction(partCents: number, totalCents: number): number {
  if (!totalCents || totalCents <= 0) return 0.5;
  return Math.min(Math.max(partCents / totalCents, 0), 1);
}

/** Cuánto se salen las barras según lo pendiente frente a lo total (0 = al día). */
export function pendingGap(pendingCents: number, totalCents: number): number {
  if (pendingCents <= 0) return 0;
  if (!totalCents || totalCents <= 0) return 1;
  // Raíz: lo poco pendiente ya se nota, lo mucho no desborda.
  return Math.min(1, Math.sqrt(pendingCents / totalCents));
}
