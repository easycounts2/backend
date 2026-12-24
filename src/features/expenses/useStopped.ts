import { useCallback, useState } from 'react';

import type { Member } from '@/features/groups/types';
import { useFocusLoad } from '@/lib/useFocusLoad';

import { listRecurring } from './api';
import { stoppedBy } from './recurring';
import type { RecurringExpense } from './types';

/** Cuántos recurrentes se han parado porque falta alguien. Es un aviso: si no se puede leer, no estorba. */
export function useStopped(groupId: string | undefined, members: readonly Member[] | undefined): number {
  const [rules, setRules] = useState<RecurringExpense[]>([]);
  const load = useCallback(async () => {
    if (groupId) await listRecurring(groupId).then(setRules, () => undefined);
  }, [groupId]);
  useFocusLoad(load);
  return members ? rules.filter((r) => stoppedBy(r, members)).length : 0;
}
