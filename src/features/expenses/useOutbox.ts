import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/lib/auth';

import { discard } from './outbox';
import { flushPending, listeners, load, persist, state } from './outboxStore';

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
