/**
 * Geometría del círculo partido. La línea que separa las mitades se coloca de forma que el
 * ÁREA de cada mitad sea exactamente su parte del reparto: 70/30 se ve 70/30, no «más o menos».
 * Puro y sin dependencias para poder probarlo.
 */

/** Área del segmento circular de altura h (0..2r) en un círculo de radio r. */
export function segmentArea(r: number, h: number): number {
  'worklet';
  const hh = Math.min(Math.max(h, 0), 2 * r);
  return r * r * Math.acos((r - hh) / r) - (r - hh) * Math.sqrt(2 * r * hh - hh * hh);
}

/** Al revés que `chordHeight`: qué parte del área queda por encima de una línea a `h` del borde. */
export function fractionAt(diameter: number, h: number): number {
  'worklet';
  const r = diameter / 2;
  return segmentArea(r, h) / (Math.PI * r * r);
}

/**
 * Altura desde arriba de la línea de corte para que la mitad superior ocupe `fraction`
 * (0..1) del área. 0,5 → justo el centro, como el logo.
 */
export function chordHeight(diameter: number, fraction: number): number {
  const f = Math.min(Math.max(Number.isFinite(fraction) ? fraction : 0.5, 0), 1);
  if (f === 0) return 0;
  if (f === 1) return diameter;
  const r = diameter / 2;
  const target = f * Math.PI * r * r;
  let lo = 0;
  let hi = diameter;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (segmentArea(r, mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Fracción de arriba a partir de céntimos (lo de una parte frente al total). Sin total, 0,5.
 * Solo para dibujar: el dinero se calcula siempre en src/domain.
 */
export function shareFraction(partCents: number, totalCents: number): number {
  if (!totalCents || totalCents <= 0) return 0.5;
  return Math.min(Math.max(partCents / totalCents, 0), 1);
}

/** Cuánto se separan las mitades según lo pendiente frente a lo total (0 = al día). */
export function pendingGap(pendingCents: number, totalCents: number): number {
  if (pendingCents <= 0) return 0;
  if (!totalCents || totalCents <= 0) return 1;
  // Raíz: lo poco pendiente ya se nota, lo mucho no desborda.
  return Math.min(1, Math.sqrt(pendingCents / totalCents));
}

/** Ancho del círculo a `y` puntos de su centro. */
export function chordAt(diameter: number, y: number): number {
  const r = diameter / 2;
  return 2 * Math.sqrt(Math.max(0, r * r - y * y));
}
