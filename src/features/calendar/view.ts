/** El calendario de todos los grupos: qué recibos hay cada mes y a quién le tocan. Solo lee. */
import type { Slice } from '@/features/home/money';
import { monthReceipts, type Receipt } from '@/features/home/month';
import { myMember } from '@/features/groups/rules';

import type { Mark } from './Month';

export interface Entry extends Receipt {
  groupId: string;
  group: string;
  currency: string;
  /** Lo paga quien mira. */
  yours: boolean;
  payerName: string;
}

/** Los recibos de un mes en todos los grupos: lo que viene y lo ya apuntado. */
export function monthEntries(slices: readonly Slice[], userId: string | null, month: string) {
  const out = { coming: [] as Entry[], done: [] as Entry[] };
  for (const { group, expenses, rules } of slices) {
    const me = myMember(group, userId)?.id;
    const live = new Set(group.members.filter((m) => !m.left_at).map((m) => m.id));
    const add = (r: Receipt): Entry => ({
      ...r,
      groupId: group.id,
      group: group.name,
      currency: group.currency,
      yours: r.payer === me,
      payerName: group.members.find((m) => m.id === r.payer)?.display_name ?? '?',
    });
    const found = monthReceipts(rules, expenses, live, me, month);
    out.coming.push(...found.coming.map(add));
    out.done.push(...found.done.map(add));
  }
  out.coming.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  out.done.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  return out;
}

/** Cómo se marca cada día: tuyo, de otra persona o de los dos. */
export function dayMarks(entries: readonly Entry[]): Map<string, Mark> {
  const marks = new Map<string, Mark>();
  for (const e of entries) {
    const kind: Mark = e.yours ? 'mine' : 'theirs';
    const before = marks.get(e.date);
    marks.set(e.date, !before || before === kind ? kind : 'both');
  }
  return marks;
}
