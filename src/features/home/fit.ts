/**
 * Tamaño de una cifra protagonista para que quepa entera en una línea: 56 px en lo normal y menos si el importe es
 * largo o la pantalla estrecha. Onest ocupa por carácter algo más de medio cuerpo en cifras.
 */
export function fitFigure(text: string, width: number, max = 56, min = 24): number {
  const wide = [...text].reduce((a, c) => a + (/[.,\s]/.test(c) ? 0.3 : 0.62), 0);
  return Math.max(min, Math.min(max, Math.floor(width / Math.max(wide, 1))));
}
