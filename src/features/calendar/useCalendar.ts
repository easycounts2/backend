import { useCallback, useRef, useState } from 'react';

import { expenseErrorMessage } from '@/features/expenses/api';
import { loadPersonal, PERSONAL_KEY } from '@/features/personal/calendar';
import type { PersonalData } from '@/features/personal/types';
import { loadWithCache, peek } from '@/lib/offlineCache';
import { useFocusLoad } from '@/lib/useFocusLoad';

import { type CalendarData, loadCalendar } from './load';

const KEY = 'calendario';

/** Lo de los grupos y lo personal, cada uno por su lado: si lo personal falla, los grupos se ven igual y se avisa. */
export function useCalendar() {
  const [data, setData] = useState<CalendarData | null>(() => peek(KEY));
  const [personal, setPersonal] = useState<PersonalData | null>(() => peek(PERSONAL_KEY));
  const [personalFailed, setPersonalFailed] = useState(false);
  const [since, setSince] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    const now = () => mine === turn.current;
    setError(null);
    const [groups, own] = await Promise.allSettled([
      loadWithCache(KEY, loadCalendar, (d) => {
        if (!now()) return;
        setData(d);
        setSince(null);
      }),
      loadWithCache(PERSONAL_KEY, loadPersonal, (d) => now() && setPersonal(d)),
    ]);
    if (!now()) return;
    if (own.status === 'fulfilled') setPersonal(own.value.data);
    setPersonalFailed(own.status === 'rejected');
    if (groups.status === 'fulfilled') {
      setData(groups.value.data);
      setSince(groups.value.offlineSince);
    } else setError(expenseErrorMessage(groups.reason));
  }, []);
  useFocusLoad(reload);

  return { data, personal, personalFailed, since, error, reload };
}
