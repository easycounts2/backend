/** «Mi dinero»: lo de quien mira en todos sus grupos. Solo lee; nunca enseña la parte de otra persona. */
import { getBalances, listExpenses, listRecurring } from '@/features/expenses/api';
import { netOf } from '@/features/expenses/rules';
import type { BalanceRow, Expense, RecurringExpense } from '@/features/expenses/types';
import { listGroups } from '@/features/groups/api';
import { myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { isNetworkError } from '@/lib/offlineCache';

import { comingReceipts, inPeriod, lastDay, type Receipt, totals } from './month';

export interface Slice {
  group: Group;
  expenses: Expense[];
  balances: BalanceRow[];
  rules: RecurringExpense[];
}

/**
 * Cada grupo activo con lo suyo. El que no se pueda leer falta, y `missing` lo dice. Con `archived` van también los
 * archivados, sin recibos por llegar: lo gastado en un viaje sigue gastado aunque se archive.
 */
export async function loadSlices(archived = false): Promise<{ slices: Slice[]; missing: number }> {
  const groups = (await listGroups()).filter((g) => archived || !g.archived_at);
  const all = await Promise.allSettled(
    groups.map(async (group) => {
      const [expenses, balances, rules] = await Promise.all([
        listExpenses(group.id),
        getBalances(group.id),
        group.archived_at ? [] : listRecurring(group.id),
      ]);
      return { group, expenses, balances, rules };
    }),
  );
  for (const r of all) if (r.status === 'rejected' && isNetworkError(r.reason)) throw r.reason;
  const slices = all.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (groups.length && !slices.length) throw (all[0] as PromiseRejectedResult).reason;
  return { slices, missing: groups.length - slices.length };
}

export interface MoneyRow {
  id: string;
  name: string;
  currency: string;
  mine: number;
  net: number;
}
export interface MoneyView {
  /** Por divisa, sin mezclar: primero la de más grupos. */
  totals: { currency: string; mine: number; paid: number }[];
  rows: MoneyRow[];
  /** Recibos que paga quien mira de aquí a fin de mes. */
  coming: (Receipt & { group: string; groupId: string; currency: string })[];
}

export function moneyView(slices: readonly Slice[], userId: string | null, month: string): MoneyView {
  const sums = new Map<string, { currency: string; mine: number; paid: number; groups: number }>();
  const rows: MoneyRow[] = [];
  const coming: MoneyView['coming'] = [];
  for (const { group, expenses, balances, rules } of slices) {
    const me = myMember(group, userId)?.id;
    if (!me) continue;
    const { mine, paid } = totals(inPeriod(expenses, month), me);
    const { currency } = group;
    const sum = sums.get(currency) ?? { currency, mine: 0, paid: 0, groups: 0 };
    sums.set(currency, { currency, mine: sum.mine + mine, paid: sum.paid + paid, groups: sum.groups + 1 });
    rows.push({ id: group.id, name: group.name, currency, mine, net: netOf(balances, me) });
    const live = new Set(group.members.filter((m) => !m.left_at).map((m) => m.id));
    for (const r of comingReceipts(rules, live, me, lastDay(month)))
      if (r.payer === me) coming.push({ ...r, group: group.name, groupId: group.id, currency });
  }
  return {
    totals: [...sums.values()]
      .sort((a, b) => b.groups - a.groups || a.currency.localeCompare(b.currency))
      .map(({ currency, mine, paid }) => ({ currency, mine, paid })),
    rows: rows.sort((a, b) => b.mine - a.mine || a.name.localeCompare(b.name)),
    coming: coming.sort((a, b) => a.date.localeCompare(b.date)),
  };
}
