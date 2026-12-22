import { useSyncExternalStore } from 'react';

/**
 * ¿Hay algo que espera tu decisión? Lo sabe la última pantalla que lo ha leído (Grupos o Actividad)
 * y lo enseña la barra. Sin número: informa, no aprieta.
 */
type Source = 'expenses' | 'other';
const waiting: Record<Source, boolean> = { expenses: false, other: false };
const listeners = new Set<() => void>();

/** Grupos solo ve gastos; los cobros y preaprobaciones los lee Actividad. Cada cual apunta lo suyo. */
export function setAttention(source: Source, next: boolean): void {
  if (next === waiting[source]) return;
  waiting[source] = next;
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const useAttention = () =>
  useSyncExternalStore(
    subscribe,
    () => waiting.expenses || waiting.other,
    () => false,
  );
