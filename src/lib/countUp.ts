/**
 * Cálculo de los fotogramas de un contador de saldo, siempre en céntimos enteros.
 *
 * Regla de honestidad: un contador nunca enseña una cifra que pueda leerse como real y engañar.
 * - Si el signo cambia (de "te deben" a "debes" o al revés), no se anima: se salta al valor final,
 *   para no pasar por cero ni por un color que no toca.
 * - Si la diferencia es pequeña (menos de 1 €), tampoco: el salto se entiende mejor.
 * - Los valores intermedios se redondean a céntimos y nunca se pasan del valor final.
 */
export function shouldAnimateCount(from: number, to: number): boolean {
  if (!Number.isInteger(from) || !Number.isInteger(to)) return false;
  if (from === to) return false;
  if (Math.sign(from) !== Math.sign(to) && from !== 0) return false;
  return Math.abs(to - from) >= 100;
}

/** Curva de salida (rápida al principio, suave al final). progress en [0, 1]. */
export function easeOut(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  return 1 - Math.pow(1 - p, 3);
}

/** Valor intermedio en céntimos enteros, acotado entre el inicio y el final. */
export function countAt(from: number, to: number, progress: number): number {
  const v = Math.round(from + (to - from) * easeOut(progress));
  return to >= from ? Math.min(to, Math.max(from, v)) : Math.max(to, Math.min(from, v));
}
