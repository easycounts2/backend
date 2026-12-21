import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/lib/auth';

import { expenseErrorMessage, saveExpense, type SaveExpenseInput } from './api';
import { discard, enqueue, flushOutbox, type OutboxItem } from './outbox';

/**
 * Estado compartido de la bandeja de salida (una por usuario y dispositivo).
 * Se guarda en el móvil; nada sale de él hasta que hay conexión.
 */
const keyFor = (userId: string) => `easycounts.outbox.v1.${userId}`;
let state: { userId: string | null; items: OutboxItem[] } = { userId: null, items: [] };
const listeners = new Set<() => void>();
let flushing = false;

function set(next: typeof state) {
  state = next;
  listeners.forEach((l) => l());
}

async function load(userId: string) {
  if (state.userId === userId) return;
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    set({ userId, items: raw ? (JSON.parse(raw) as OutboxItem[]) : [] });
  } catch {
    set({ userId, items: [] });
  }
}

async function persist(items: OutboxItem[]) {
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

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useOutbox(groupId?: string) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const snap = useSyncExternalStore(subscribe, () => state);

  useEffect(() => {
    if (!userId) return;
    void load(userId).then(() => flushPending());
    // Al volver a la app y cada 30 s mientras haya algo pendiente.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void flushPending();
    });
    const id = setInterval(() => void flushPending(), 30_000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, [userId]);

  const items = snap.userId === userId ? snap.items.filter((x) => !groupId || x.input.groupId === groupId) : [];
  const remove = useCallback((clientKey: string) => persist(discard(state.items, clientKey)), []);
  return { items, flush: flushPending, remove };
}
