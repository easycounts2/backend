import { useCallback, useState } from 'react';

import { useFocusLoad } from '@/lib/useFocusLoad';

import { listRecurring } from './api';
import type { Expense, RecurringExpense } from './types';

/**
 * La regla viva de un gasto que se repite. null = no se repite; undefined = aún no se sabe (o no se ha podido leer):
 * mientras tanto no se ofrece nada, para no ofrecer lo que ya está hecho.
 */
export function useRepeat(expense: Pick<Expense, 'group_id' | 'recurring_id'> | null | undefined) {
  const [found, setFound] = useState<{ id: string; rule: RecurringExpense | null } | undefined>(undefined);
  const group = expense?.group_id;
  const id = expense?.recurring_id;
  const reload = useCallback(async () => {
    if (!group || !id) return;
    await listRecurring(group).then(
      (all) => setFound({ id, rule: all.find((r) => r.id === id) ?? null }),
      () => undefined,
    );
  }, [group, id]);
  useFocusLoad(reload);
  const rule = !expense ? undefined : !id ? null : found?.id === id ? found.rule : undefined;
  return { rule, reload };
}
