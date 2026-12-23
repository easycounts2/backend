import { useCallback, useRef, useState } from 'react';

import { getGroup, groupErrorMessage, listGroups } from './api';
import type { Group } from './types';
import { loadWithCache, peek, remember } from '@/lib/offlineCache';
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
  // Lo ya visto se enseña al momento y se refresca por detrás: entrar en un grupo no tiene espera.
  const [seen] = useState(() => (cacheKey ? peek<T>(cacheKey) : null));
  const [data, setData] = useState<T>(seen ?? initial);
  const [offlineSince, setOfflineSince] = useState<string | null>(null);
  const [loading, setLoading] = useState(seen === null);
  const [error, setError] = useState<string | null>(null);

  // Sin nada que enseñar, reintentar es volver a cargar: si no, asomaría «no existe» mientras llega la respuesta.
  const shown = useRef(seen !== null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      if (!shown.current) setLoading(true);
      if (cacheKey) {
        const r = await loadWithCache(cacheKey, load);
        setData(r.data);
        setOfflineSince(r.offlineSince);
      } else {
        setData(await load());
      }
      shown.current = true;
    } catch (e) {
      setError(groupErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [load, cacheKey]);

  useFocusLoad(reload);

  return { data, loading, error, offlineSince, reload };
}

async function loadGroups(): Promise<Group[]> {
  const groups = await listGroups();
  groups.forEach((g) => remember(`group.${g.id}`, g));
  return groups;
}

export const useGroups = () => useLoader<Group[]>(loadGroups, [], 'groups');

export function useGroup(id: string | undefined) {
  const load = useCallback(() => (id ? getGroup(id) : Promise.resolve(null)), [id]);
  return useLoader<Group | null>(load, null, id ? `group.${id}` : null);
}
