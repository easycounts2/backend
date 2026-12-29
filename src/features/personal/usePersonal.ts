import { useCallback, useRef, useState } from 'react';

import { expenseErrorMessage } from '@/features/expenses/api';
import { loadSlices } from '@/features/home/money';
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

/** Lo personal y la parte de quien mira en sus grupos. Si los grupos fallan, lo personal se ve igual y se avisa. */
export function usePersonal() {
  const [state, setState] = useState<State>(() => ({ data: peek(PERSONAL_KEY), groups: peek(GROUPS_KEY) }));
  const [since, setSince] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [groupsError, setGroupsError] = useState(false);
  const turn = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    const now = () => mine === turn.current;
    const put = (part: Partial<State>) => now() && setState((s) => ({ ...s, ...part }));
    setError(null);
    const [own, groups] = await Promise.allSettled([
      loadWithCache(PERSONAL_KEY, loadPersonal, (data) => {
        put({ data });
        if (now()) setSince(null);
      }),
      loadWithCache(GROUPS_KEY, loadGroups, (g) => put({ groups: g })),
    ]);
    if (!now()) return;
    if (own.status === 'fulfilled') {
      put({ data: own.value.data });
      setSince(own.value.offlineSince);
    } else setError(expenseErrorMessage(own.reason));
    if (groups.status === 'fulfilled') put({ groups: groups.value.data });
    setGroupsError(groups.status === 'rejected');
  }, []);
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
