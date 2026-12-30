import { useCallback, useRef, useState } from 'react';

import { listRecurring } from '@/features/expenses/api';
import type { RecurringExpense } from '@/features/expenses/types';
import type { Group } from '@/features/groups/types';
import { listBudgets, listChildren } from '@/features/planning/api';
import type { Budget, Child } from '@/features/planning/types';
import { isNetworkError, loadWithCache, peek } from '@/lib/offlineCache';
import { useFocusLoad } from '@/lib/useFocusLoad';

import { type Goal, listGoals } from './goals';
import { templateOf } from './template';

/** Lo que la portada enseña además de gastos y saldos. Null: no se ha podido leer, y así se dice. */
export interface Extras {
  rules: RecurringExpense[] | null;
  budgets: Budget[] | null;
  children: Child[] | null;
  goals: Goal[] | null;
}

/** Cada cosa por su lado: si una falla, las demás siguen. Solo se pide lo que el tipo de grupo enseña. */
async function load(group: Pick<Group, 'id' | 'kind'>, guest: boolean): Promise<Extras> {
  const { signals, more } = templateOf(group.kind);
  const none = Promise.resolve(null);
  const all = await Promise.allSettled([
    listRecurring(group.id),
    signals.includes('budget') ? listBudgets(group.id) : none,
    more.includes('children') ? listChildren(group.id) : none,
    more.includes('goals') && !guest ? listGoals(group.id) : none,
  ]);
  // Sin red manda la última copia entera, no una a medias.
  for (const r of all) if (r.status === 'rejected' && isNetworkError(r.reason)) throw r.reason;
  const [rules, budgets, children, goals] = all.map((r) => (r.status === 'fulfilled' ? r.value : null));
  return { rules, budgets, children, goals } as Extras;
}

const nothing: Extras = { rules: null, budgets: null, children: null, goals: null };

export function useExtras(group: Pick<Group, 'id' | 'kind'> | null, guest = false) {
  const id = group?.id;
  const kind = group?.kind;
  const [data, setData] = useState<Extras | null>(() => (id ? peek<Extras>(`home.${id}`) : null));
  const turn = useRef(0);
  const reload = useCallback(async () => {
    if (!id || !kind) return;
    const mine = ++turn.current;
    const show = (d: Extras) => {
      if (mine === turn.current) setData(d);
    };
    try {
      show((await loadWithCache(`home.${id}`, () => load({ id, kind }, guest), show)).data);
    } catch {
      show(nothing);
    }
  }, [id, kind, guest]);
  useFocusLoad(reload);
  return { data: data ?? nothing, loading: data === null, reload };
}
