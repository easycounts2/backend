/**
 * Lo que tiene fecha en todos los grupos de quien mira, en una sola lista. Solo lee y suma: no apunta ni decide nada.
 * Una cifra suma únicamente cuando el gasto está aceptado; lo previsto y lo que espera van aparte.
 */
import { isoDate, needsMyDecision } from '@/features/expenses/rules';
import type { Expense, RecurringExpense, Settlement } from '@/features/expenses/types';
import { myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { comingReceipts, lastDay, shiftMonth } from '@/features/home/month';
import { templateOf } from '@/features/home/template';
import { monthOf } from '@/features/planning/rules';

import { type Range, within } from './dates';

export const KINDS = ['gastos', 'recibos', 'pagos', 'decidir', 'ingresos', 'metas'] as const;
/** Lo que se puede filtrar. Los dos últimos solo existen en lo personal. */
export type Kind = (typeof KINDS)[number];

/**
 * `counts` ya cuenta · `coming` recibo que aún no ha llegado · `waiting` espera a alguien, tú incluido o no ·
 * `disputed` en disputa · `none` no es un gasto (un pago, un plazo, un repaso).
 */
export type State = 'counts' | 'coming' | 'waiting' | 'disputed' | 'none';

interface Base {
  key: string;
  date: string;
  groupId: string;
  group: string;
  currency: string;
  /** Con qué filtros sale: un gasto sin plazo que espera tu decisión sale en «gastos» y en «decidir». */
  kinds: readonly Kind[];
  state: State;
  /** Te toca hacer algo. */
  todo: boolean;
  title: string;
  cents: number;
  /** La parte de quien mira. */
  mine: number;
}
export type CalEvent = Base &
  (
    | { type: 'expense'; expenseId: string }
    | { type: 'receipt'; payer: string; iPay: boolean }
    | { type: 'payment'; other: string; toMe: boolean }
    | { type: 'deadline' | 'document'; expenseId: string }
    | { type: 'review' }
    | { type: 'personal'; entry: PersonalDay['kind']; href: string }
  );

/** Un apunte personal con fecha, tal como lo da `features/personal`. Solo lo ve su dueño. */
export interface PersonalDay {
  key: string;
  date: string;
  title: string;
  cents: number;
  currency: string;
  kind: 'gasto' | 'ingreso' | 'meta';
  /** False: su día aún no ha llegado. */
  done: boolean;
  href: string;
}
/** Lo personal se filtra como un grupo más; el identificador no puede chocar con el de un grupo (uuid). */
export const PERSONAL = 'personal';

export interface Source {
  group: Group;
  expenses: Expense[];
  settlements: Settlement[];
  /** Null: no se han podido leer. */
  rules: RecurringExpense[] | null;
}

/** El día de aquí de un instante con hora: un plazo que vence a las 23:30 en UTC ya es del día siguiente en Madrid. */
const dayOf = (at: string) => (at.length > 10 ? isoDate(new Date(at)) : at);

function groupEvents(
  { group, expenses, settlements, rules }: Source,
  userId: string | null,
  range: Range,
  today: string,
) {
  const me = myMember(group, userId);
  if (!me) return [];
  const out: CalEvent[] = [];
  const base = { groupId: group.id, group: group.name, currency: group.currency, cents: 0, mine: 0 };
  const nameOf = (id: string) => group.members.find((m) => m.id === id)?.display_name ?? '?';
  const open = !group.archived_at;

  for (const e of expenses) {
    // Lo rechazado no cuenta ni espera nada: su sitio es el historial del grupo.
    if (e.status === 'rejected') continue;
    const mineToDecide = open && e.status === 'pending' && needsMyDecision(e, me.id);
    const due = mineToDecide && e.decide_by ? dayOf(e.decide_by) : null;
    out.push({
      ...base,
      key: `g:${e.id}`,
      type: 'expense',
      expenseId: e.id,
      date: e.spent_at.slice(0, 10),
      title: e.description,
      cents: e.amount_cents,
      mine: e.shares.find((s) => s.member_id === me.id)?.amount_cents ?? 0,
      state: e.status === 'accepted' ? 'counts' : e.status === 'disputed' ? 'disputed' : 'waiting',
      todo: mineToDecide,
      // Con plazo, «decidir» lo enseña una vez: el día que vence.
      kinds: [e.recurring_id ? 'recibos' : 'gastos', ...(mineToDecide && !due ? (['decidir'] as const) : [])],
    });
    const task = { ...base, title: e.description, expenseId: e.id, state: 'none', todo: true } as const;
    if (due) out.push({ ...task, key: `p:${e.id}`, type: 'deadline', date: due, kinds: ['decidir'] });
    if (open && e.doc_due && !e.receipt_path && e.created_by && e.created_by === userId)
      out.push({ ...task, key: `d:${e.id}`, type: 'document', date: dayOf(e.doc_due), kinds: ['decidir'] });
  }

  for (const s of settlements) {
    const toMe = s.to_member === me.id;
    // Los pagos entre otras dos personas no son cosa de quien mira.
    if (s.voided_at || (!toMe && s.from_member !== me.id)) continue;
    const todo = open && toMe && !s.confirmed_at;
    out.push({
      ...base,
      key: `s:${s.id}`,
      type: 'payment',
      date: s.settled_on.slice(0, 10),
      title: '',
      other: nameOf(toMe ? s.from_member : s.to_member),
      toMe,
      cents: s.amount_cents,
      state: 'none',
      todo,
      kinds: todo ? ['pagos', 'decidir'] : ['pagos'],
    });
  }

  if (!open) return out;
  const live = new Set(group.members.filter((m) => !m.left_at).map((m) => m.id));
  for (const r of comingReceipts(rules ?? [], live, me.id, range.to))
    out.push({
      ...base,
      key: `r:${r.key}`,
      type: 'receipt',
      date: r.date,
      title: r.name,
      cents: r.cents,
      mine: r.mine,
      payer: nameOf(r.payer),
      iPay: r.payer === me.id,
      state: 'coming',
      todo: false,
      kinds: ['recibos'],
    });
  if (templateOf(group.kind).tabs.includes('review') && me.role !== 'observer')
    for (let m = monthOf(range.from); m <= range.to; m = shiftMonth(m, 1))
      if (lastDay(m) >= today)
        out.push({
          ...base,
          key: `x:${group.id}:${m}`,
          type: 'review',
          date: lastDay(m),
          title: '',
          state: 'none',
          todo: false,
          kinds: ['decidir'],
        });
  return out;
}

const PERSONAL_KIND = { gasto: 'gastos', ingreso: 'ingresos', meta: 'metas' } as const;
/** Lo tuyo fuera de los grupos. Un gasto es entero tuyo; un ingreso o una meta se ven, pero no son gasto. */
const personalEvents = (days: readonly PersonalDay[]): CalEvent[] =>
  days.map((d) => ({
    type: 'personal',
    key: `${PERSONAL}:${d.key}`,
    date: d.date,
    groupId: PERSONAL,
    group: '',
    currency: d.currency,
    kinds: [PERSONAL_KIND[d.kind]],
    state: d.kind !== 'gasto' ? 'none' : d.done ? 'counts' : 'coming',
    todo: false,
    title: d.title,
    cents: d.cents,
    mine: d.kind === 'gasto' ? d.cents : 0,
    entry: d.kind,
    href: d.href,
  }));

/** Todo lo que cae en el periodo, por día y, dentro, primero lo que te toca. */
export function eventsIn(
  sources: readonly Source[],
  userId: string | null,
  range: Range,
  today: string,
  personal: readonly PersonalDay[] = [],
): CalEvent[] {
  return [...sources.flatMap((s) => groupEvents(s, userId, range, today)), ...personalEvents(personal)]
    .filter((e) => within(e.date, range))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        Number(b.todo) - Number(a.todo) ||
        b.cents - a.cents ||
        a.key.localeCompare(b.key),
    );
}

export interface Filters {
  groups: readonly string[];
  kinds: readonly Kind[];
}
export const NO_FILTERS: Filters = { groups: [], kinds: [] };

/** Sin elegir nada se ve todo. Entre grupos suma, entre tipos suma, y los dos a la vez se cruzan. */
export const applyFilters = (events: readonly CalEvent[], f: Filters) =>
  events.filter(
    (e) =>
      (!f.groups.length || f.groups.includes(e.groupId)) &&
      (!f.kinds.length || e.kinds.some((k) => f.kinds.includes(k))),
  );

/** Los filtros van en la dirección. Lo que no se reconozca (otro grupo, un tipo inventado) se ignora. */
export function readFilters(groups: unknown, kinds: unknown, known: readonly string[]): Filters {
  const list = (v: unknown) => (typeof v === 'string' && v ? [...new Set(v.split(','))] : []);
  return {
    groups: list(groups).filter((g) => known.includes(g)),
    kinds: list(kinds).filter((k): k is Kind => (KINDS as readonly string[]).includes(k)),
  };
}

export interface Sum {
  currency: string;
  /** Tu parte de lo aceptado. */
  mine: number;
  /** Lo aceptado, entero. */
  total: number;
  /** Tu parte de los recibos que faltan. */
  coming: number;
}
/** Por divisa, sin mezclar nunca: primero la que más se repite. */
export function sums(events: readonly CalEvent[]): Sum[] {
  const by = new Map<string, Sum & { n: number }>();
  for (const e of events) {
    if (e.state !== 'counts' && e.state !== 'coming') continue;
    const s = by.get(e.currency) ?? { currency: e.currency, mine: 0, total: 0, coming: 0, n: 0 };
    s.n += 1;
    if (e.state === 'coming') s.coming += e.mine;
    else {
      s.mine += e.mine;
      s.total += e.cents;
    }
    by.set(e.currency, s);
  }
  return [...by.values()]
    .sort((a, b) => b.n - a.n || a.currency.localeCompare(b.currency))
    .map(({ currency, mine, total, coming }) => ({ currency, mine, total, coming }));
}

export interface DayMark {
  /** Tu parte sobre el total del día, de 0 a 1; null si ese día no hay ningún importe que enseñar. */
  part: number | null;
  /** Todo lo que se ve de ese día está por llegar. */
  coming: boolean;
  /** Te toca hacer algo. */
  todo: boolean;
  count: number;
}
/**
 * Qué se dibuja en cada día. Las dos barras del logo: tu parte y la de los demás. Con dos divisas el mismo día manda
 * la de más movimientos: sumarlas daría una proporción falsa.
 */
export function dayMarks(events: readonly CalEvent[]): Map<string, DayMark> {
  const days = new Map<string, CalEvent[]>();
  for (const e of events) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  return new Map(
    [...days].map(([day, list]) => {
      const [main] = sums(list);
      const mine = main
        ? list.filter((e) => e.currency === main.currency && (e.state === 'counts' || e.state === 'coming'))
        : [];
      const total = mine.reduce((a, e) => a + e.cents, 0);
      return [
        day,
        {
          part: total ? mine.reduce((a, e) => a + e.mine, 0) / total : null,
          coming: mine.length > 0 && mine.every((e) => e.state === 'coming'),
          todo: list.some((e) => e.todo),
          count: list.length,
        },
      ] as const;
    }),
  );
}

export interface MonthSum {
  month: string;
  mine: number;
  /** Lo de los demás en esos mismos gastos. */
  rest: number;
  /** No hay nada aceptado aún: son recibos por llegar. */
  coming: boolean;
  todo: boolean;
}
/** Los doce meses de un año en una divisa. Con algo ya aceptado no se le suma lo previsto: serían dos cosas en una cifra. */
export function yearSums(events: readonly CalEvent[], year: string, currency: string): MonthSum[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}-01`;
    const own = events.filter((e) => monthOf(e.date) === month);
    const add = (state: State) =>
      own
        .filter((e) => e.currency === currency && e.state === state)
        .reduce((a, e) => ({ mine: a.mine + e.mine, rest: a.rest + e.cents - e.mine }), { mine: 0, rest: 0 });
    const done = add('counts');
    const coming = !done.mine && !done.rest;
    return { month, ...(coming ? add('coming') : done), coming, todo: own.some((e) => e.todo) };
  });
}
