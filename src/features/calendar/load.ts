/** Lo que necesita el calendario de cada grupo. El que no se pueda leer falta, y se dice cuántos. */
import { listExpenses, listRecurring, listSettlements } from '@/features/expenses/api';
import { listGroups } from '@/features/groups/api';
import { isNetworkError } from '@/lib/offlineCache';

import type { Source } from './events';

export interface CalendarData {
  sources: Source[];
  missing: number;
}

export async function loadCalendar(): Promise<CalendarData> {
  // También los archivados: un viaje cerrado en agosto sigue siendo parte del año.
  const groups = await listGroups();
  const all = await Promise.allSettled(
    groups.map(async (group): Promise<Source> => {
      const [expenses, settlements, rules] = await Promise.all([
        listExpenses(group.id),
        listSettlements(group.id),
        group.archived_at
          ? []
          : listRecurring(group.id).catch((e) => {
              if (isNetworkError(e)) throw e;
              return null;
            }),
      ]);
      return { group, expenses, settlements, rules };
    }),
  );
  // Sin red manda la última copia entera, no una a medias.
  for (const r of all) if (r.status === 'rejected' && isNetworkError(r.reason)) throw r.reason;
  const sources = all.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (groups.length && !sources.length) throw (all[0] as PromiseRejectedResult).reason;
  return { sources, missing: groups.length - sources.length };
}
