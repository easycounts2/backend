import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getGroup, groupErrorMessage, listGroups } from './api';
import type { Group } from './types';

interface Loadable<T> {
  data: T;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/** Carga al enfocar la pantalla (al volver de crear o invitar se ve el cambio). `load` debe ser estable. */
function useLoader<T>(load: () => Promise<T>, initial: T): Loadable<T> {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      setData(await load());
    } catch (e) {
      setError(groupErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return { data, loading, error, reload };
}

export const useGroups = () => useLoader<Group[]>(listGroups, []);

export function useGroup(id: string | undefined) {
  const load = useCallback(() => (id ? getGroup(id) : Promise.resolve(null)), [id]);
  return useLoader<Group | null>(load, null);
}
