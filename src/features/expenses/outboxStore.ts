import AsyncStorage from '@react-native-async-storage/async-storage';

import { expenseErrorMessage, saveExpense, type SaveExpenseInput } from './api';
import { enqueue, flushOutbox, type OutboxItem } from './outbox';

/**
 * Estado compartido de la bandeja de salida (una por usuario y dispositivo).
 * Se guarda en el móvil; nada sale de él hasta que hay conexión.
 */
const keyFor = (userId: string) => `easycounts.outbox.v1.${userId}`;
export let state: { userId: string | null; items: OutboxItem[] } = { userId: null, items: [] };
export const listeners = new Set<() => void>();
let flushing = false;

function set(next: typeof state) {
  state = next;
  listeners.forEach((l) => l());
}

export async function load(userId: string) {
  if (state.userId === userId) return;
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    set({ userId, items: raw ? (JSON.parse(raw) as OutboxItem[]) : [] });
  } catch {
    set({ userId, items: [] });
  }
}

export async function persist(items: OutboxItem[]) {
  if (!state.userId) return;
  set({ ...state, items });
  await AsyncStorage.setItem(keyFor(state.userId), JSON.stringify(items));
}

/** Guarda un alta para enviarla cuando vuelva la conexión. */
export async function queueExpense(userId: string, input: SaveExpenseInput) {
  await load(userId);
  await persist(enqueue(state.items, input));
}

/** Intenta enviar lo pendiente. Devuelve cuántos se enviaron. */
export async function flushPending(): Promise<number> {
  if (flushing || !state.items.some((x) => !x.failed)) return 0;
  flushing = true;
  try {
    const r = await flushOutbox(state.items, saveExpense, expenseErrorMessage);
    await persist(r.items);
    return r.sent;
  } finally {
    flushing = false;
  }
}

/** Cuántos gastos siguen en este dispositivo sin llegar al grupo. */
export async function pendingCount(userId: string): Promise<number> {
  await load(userId);
  return state.items.length;
}

/** Al salir o borrar la cuenta: en un móvil compartido no quedan ni conceptos ni importes. */
export async function clearOutbox(userId: string): Promise<void> {
  if (state.userId === userId) set({ userId: null, items: [] });
  await AsyncStorage.removeItem(keyFor(userId)).catch(() => undefined);
}
