import { useCallback, useState } from 'react';

import { getBalances, listExpenses, listRecurring } from '@/features/expenses/api';
import { rememberGlance } from '@/features/expenses/hooks';
import { isoDate, netOf, suggestedTransfers } from '@/features/expenses/rules';
import { activeMembers, myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { comingReceipts, lastDay, newestFirst, shiftMonth, totals } from '@/features/home/month';
import { monthOf } from '@/features/planning/rules';
import { loadWithCache } from '@/lib/offlineCache';
import { useFocusLoad } from '@/lib/useFocusLoad';

import { setAttention } from './attention';
import { nextStep, type NextStep } from './nextStep';
import { allSquare, meterOf, paidUp, waitingForMe } from './standing';

export interface GroupState {
  net: number;
  /** Lo que has puesto y lo que te toca. Falta en las copias guardadas por versiones anteriores. */
  meter?: { put: number; due: number } | null;
  step: NextStep;
  /** Con quién, si tu saldo se cierra con una sola persona. */
  other: string | null;
  /** Lo aceptado desde el principio. */
  total: number;
  last: { what: string; date: string } | null;
  /** Gastos que esperan mi decisión. */
  waiting: number;
  /** Nadie debe nada y no queda nada por decidir. */
  square: boolean;
  paid: { done: number; of: number };
  /** El próximo recibo fijo, de aquí a final del mes que viene. */
  receipt: { name: string; date: string } | null;
}

async function read(g: Group, userId: string | undefined): Promise<GroupState> {
  const [expenses, balances, rules] = await Promise.all([
    listExpenses(g.id),
    getBalances(g.id),
    // Sin los recibos, lo demás sigue siendo verdad: esa línea no sale.
    listRecurring(g.id).catch(() => []),
  ]);
  rememberGlance(g.id, expenses, balances);
  const me = myMember(g, userId ?? null)?.id;
  const people = activeMembers(g).filter((m) => m.role !== 'observer');
  const mine = suggestedTransfers(balances).filter((x) => x.from === me || x.to === me);
  const last = expenses.filter((e) => e.status !== 'rejected').sort(newestFirst)[0];
  const until = lastDay(shiftMonth(monthOf(isoDate()), 1));
  const next = comingReceipts(rules, new Set(activeMembers(g).map((m) => m.id)), me, until)[0];
  return {
    net: netOf(balances, me),
    meter: meterOf(balances.find((b) => b.member_id === me)),
    step: nextStep(expenses, balances, me),
    other: mine.length === 1 ? (mine[0].from === me ? mine[0].to : mine[0].from) : null,
    total: totals(expenses, me).total,
    last: last ? { what: last.description, date: last.spent_at } : null,
    waiting: waitingForMe(expenses, me),
    square: allSquare(balances, expenses),
    paid: paidUp(
      balances,
      people.map((m) => m.id),
    ),
    receipt: next ? { name: next.name, date: next.date } : null,
  };
}

/**
 * En qué punto está cada grupo activo, para la lista. Solo lee: apuntar recurrentes y revisar plazos sigue pasando al
 * entrar en el grupo. Si uno falla, ese grupo se queda sin estado y no se afirma nada de él. Sin conexión, la última
 * copia de este dispositivo; el aviso de arriba dice de cuándo es.
 */
export function useGroupStates(groups: Group[], userId: string | undefined) {
  const [states, setStates] = useState<Record<string, GroupState>>({});
  /** Ya se ha intentado con todos: lo que falte es que no se ha podido leer. */
  const [done, setDone] = useState(false);
  const load = useCallback(async () => {
    const active = groups.filter((g) => !g.archived_at);
    if (!active.length) return;
    const results = await Promise.allSettled(
      active.map(async (g) => {
        const late = (s: GroupState) => setStates((all) => ({ ...all, [g.id]: s }));
        return [g.id, (await loadWithCache(`state.${g.id}`, () => read(g, userId), late)).data] as const;
      }),
    );
    const known = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    setStates(Object.fromEntries(known));
    setDone(true);
    const some = known.some(([, s]) => s.step.kind === 'decide');
    // Si algún grupo no se ha podido leer, no se afirma que no quede nada.
    if (some || known.length === active.length) setAttention('expenses', some);
  }, [groups, userId]);
  useFocusLoad(load);
  return { states, ready: done };
}
