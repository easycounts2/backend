import { useCallback, useState } from 'react';

import { getGroup, groupErrorMessage, listGroups } from './api';
import type { Group } from './types';
import { loadWithCache } from '@/lib/offlineCache';
import { useFocusLoad } from '@/lib/useFocusLoad';

interface Loadable<T> {
  data: T;
  loading: boolean;
  error: string | null;
  /** Fecha de la copia que se está enseñando porque no hay conexión (null si los datos son frescos). */
  offlineSince: string | null;
  reload: () => Promise<void>;
}

/** Carga al enfocar la pantalla (al volver de crear o invitar se ve el cambio). `load` debe ser estable. */
function useLoader<T>(load: () => Promise<T>, initial: T, cacheKey: string | null): Loadable<T> {
  const [data, setData] = useState<T>(initial);
  const [offlineSince, setOfflineSince] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      if (cacheKey) {
        const r = await loadWithCache(cacheKey, load);
        setData(r.data);
        setOfflineSince(r.offlineSince);
      } else {
        setData(await load());
      }
    } catch (e) {
      setError(groupErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [load, cacheKey]);

  useFocusLoad(reload);

  return { data, loading, error, offlineSince, reload };
}

export const useGroups = () => useLoader<Group[]>(listGroups, [], 'groups');

export function useGroup(id: string | undefined) {
  const load = useCallback(() => (id ? getGroup(id) : Promise.resolve(null)), [id]);
  return useLoader<Group | null>(load, null, id ? `group.${id}` : null);
}
