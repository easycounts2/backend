import { useCallback, useState } from 'react';

import { groupCircleState } from '@/components/brand';
import { getBalances, listExpenses } from '@/features/expenses/api';
import { rememberGlance } from '@/features/expenses/hooks';
import { netOf } from '@/features/expenses/rules';
import { myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { useFocusLoad } from '@/lib/useFocusLoad';

import { setAttention } from './attention';
import { nextStep, type NextStep } from './nextStep';

export interface GroupState {
  net: number;
  step: NextStep;
  apart: number;
  shift: number;
}

/**
 * En qué punto está cada grupo activo, para dibujar su círculo en la lista. Solo lee: apuntar
 * recurrentes y revisar plazos sigue pasando al entrar en el grupo. Si uno falla, ese grupo se
 * queda sin estado y no se afirma nada de él.
 */
export function useGroupStates(groups: Group[], userId: string | undefined) {
  const [states, setStates] = useState<Record<string, GroupState>>({});
  const load = useCallback(async () => {
    const active = groups.filter((g) => !g.archived_at);
    const results = await Promise.allSettled(
      active.map(async (g) => {
        const [expenses, balances] = await Promise.all([listExpenses(g.id), getBalances(g.id)]);
        rememberGlance(g.id, expenses, balances);
        const me = myMember(g, userId ?? null)?.id;
        const { apart, shift } = groupCircleState(balances, expenses);
        return [g.id, { net: netOf(balances, me), step: nextStep(expenses, balances, me), apart, shift }] as const;
      }),
    );
    const read = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    setStates(Object.fromEntries(read));
    const some = read.some(([, s]) => s.step.kind === 'decide');
    // Si algún grupo no se ha podido leer, no se afirma que no quede nada.
    if (some || read.length === active.length) setAttention('expenses', some);
  }, [groups, userId]);
  useFocusLoad(load);
  return states;
}
