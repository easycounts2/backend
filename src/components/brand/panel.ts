import type { FieldName, TypeVariant } from '@/theme';

/** Estado que cuenta el panel de saldo. `empty` = sin gastos todavía (o cargando): nada que celebrar. */
export type PanelState = 'empty' | 'pending' | 'open' | 'square';

export function panelState(s: { expenses: number; pending: number; square: boolean }): PanelState {
  if (s.expenses === 0) return 'empty';
  if (s.pending > 0) return 'pending';
  return s.square ? 'square' : 'open';
}

/** Código de color de los estados según el kit de marca. */
export function panelField(state: PanelState): FieldName {
  return state === 'open' ? 'pino' : state === 'square' ? 'alba' : 'menta';
}

/**
 * Tamaño de la cifra: el mayor que cabe entero en el panel. Onest SemiBold ocupa como mucho
 * 0,6 veces su tamaño por carácter; el panel deja 96 px de márgenes y no pasa de 560 de ancho.
 */
export function panelVariant(text: string, windowWidth: number): TypeVariant {
  const room = Math.min(windowWidth, 560) - 96;
  if (text.length * 56 * 0.6 <= room) return 'hero';
  if (text.length * 40 * 0.6 <= room) return 'display';
  return 'title';
}
