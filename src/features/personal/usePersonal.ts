import { useCallback, useEffect, useRef, useState } from 'react';

import { expenseErrorMessage } from '@/features/expenses/api';
import { loadSlices } from '@/features/home/money';
import { useAuth } from '@/lib/auth';
import { loadWithCache, peek } from '@/lib/offlineCache';
import { useFocusLoad } from '@/lib/useFocusLoad';

import { loadPersonal, PERSONAL_KEY } from './api';
import type { PersonalData } from './types';

type Groups = Awaited<ReturnType<typeof loadSlices>>;
const GROUPS_KEY = 'personal-grupos';
const loadGroups = () => loadSlices(true);

interface State {
  data: PersonalData | null;
  groups: Groups | null;
}

/**
 * Lo último leído llega a todas las pantallas abiertas de la misma cuenta: guardar o deshacer ocurre en el
 * formulario, que puede haberse cerrado ya, y la lista de debajo tiene que cambiar con él.
 */
type Listener = (user: string | null, data: PersonalData) => void;
const listeners = new Set<Listener>();
let asked = 0;
let told = 0;

/** Lo personal y la parte de quien mira en sus grupos. Si los grupos fallan, lo personal se ve igual y se avisa. */
export function usePersonal() {
  const [state, setState] = useState<State>(() => ({ data: peek(PERSONAL_KEY), groups: peek(GROUPS_KEY) }));
  const [since, setSince] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [groupsError, setGroupsError] = useState(false);
  const turn = useRef(0);
  const { session } = useAuth();
  const user = session?.user.id ?? null;

  useEffect(() => {
    const listen: Listener = (who, data) => {
      if (who === user) setState((s) => ({ ...s, data }));
    };
    listeners.add(listen);
    return () => void listeners.delete(listen);
  }, [user]);

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    const order = ++asked;
    const now = () => mine === turn.current;
    const put = (part: Partial<State>) => now() && setState((s) => ({ ...s, ...part }));
    // Una respuesta antigua que llega tarde no pisa a una más nueva.
    const tell = (data: PersonalData) => {
      if (order < told) return;
      told = order;
      listeners.forEach((l) => l(user, data));
    };
    setError(null);
    const [own, groups] = await Promise.allSettled([
      loadWithCache(PERSONAL_KEY, loadPersonal, (data) => {
        tell(data);
        if (now()) setSince(null);
      }),
      loadWithCache(GROUPS_KEY, loadGroups, (g) => put({ groups: g })),
    ]);
    if (own.status === 'fulfilled') tell(own.value.data);
    if (!now()) return;
    if (own.status === 'fulfilled') {
      setSince(own.value.offlineSince);
    } else setError(expenseErrorMessage(own.reason));
    if (groups.status === 'fulfilled') put({ groups: groups.value.data });
    setGroupsError(groups.status === 'rejected');
  }, [user]);
  useFocusLoad(reload);

  return {
    data: state.data,
    slices: state.groups?.slices ?? [],
    /** Aún no se sabe lo de los grupos: el total saldría corto. */
    waiting: !state.groups && !groupsError,
    partial: groupsError || Boolean(state.groups?.missing),
    since,
    error,
    reload,
  };
}
