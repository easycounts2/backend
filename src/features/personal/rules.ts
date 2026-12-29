/**
 * Las cuentas de una persona: lo suyo más su parte de los grupos, sin sumar dos veces ni mezclar divisas.
 * Regla que se prueba siempre: entra = gastado + por llegar + apartado + lo que queda, al céntimo.
 */
import { sumCents } from '@/domain';
import { recurringSplit } from '@/features/expenses/recurring';
import type { Recurrence } from '@/features/expenses/types';
import { myMember } from '@/features/groups/rules';
import type { Slice } from '@/features/home/money';
import { comingReceipts, daysBetween, inPeriod, lastDay, shiftMonth } from '@/features/home/month';
import { monthOf } from '@/features/planning/rules';

import type { Every, Fixed, Item, MyGoal, PersonalData } from './types';

const MONTHS: Record<Exclude<Every, 'semana'>, number> = { mes: 1, bimestre: 2, trimestre: 3, ano: 12 };
const OF_GROUP: Record<Recurrence, Every> = { weekly: 'semana', monthly: 'mes', yearly: 'ano' };

/** La vez n: el 31 cae en el último día de los meses cortos y vuelve al 31 en el siguiente. */
export function occurrence(anchor: string, every: Every, n: number): string {
  const [y, m, d] = anchor.split('-').map(Number);
  if (every === 'semana') return new Date(Date.UTC(y, m - 1, d + 7 * n)).toISOString().slice(0, 10);
  const month = m - 1 + MONTHS[every] * n;
  const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, month, Math.min(d, last))).toISOString().slice(0, 10);
}

type Dates = Pick<Fixed, 'every' | 'anchor_on' | 'starts_on' | 'ends_on'>;

/** Los días que toca un fijo entre dos fechas, las dos incluidas. */
export function fixedDates(f: Dates, from: string, to: string): string[] {
  const first = f.starts_on > from ? f.starts_on : from;
  const last = f.ends_on && f.ends_on < to ? f.ends_on : to;
  const out: string[] = [];
  for (let n = 0, date = f.anchor_on; date <= last; n += 1, date = occurrence(f.anchor_on, f.every, n))
    if (date >= first) out.push(date);
  return out;
}

/** La próxima vez desde un día, o null si ya no hay más. */
export function nextDate(f: Dates, from: string): string | null {
  const start = f.starts_on > from ? f.starts_on : from;
  let n = 0;
  let date = f.anchor_on;
  while (date < start) date = occurrence(f.anchor_on, f.every, (n += 1));
  return f.ends_on && date > f.ends_on ? null : date;
}

export const isLive = (f: Dates, today: string) => nextDate(f, today) !== null;

/** Gastos e ingresos propios entre dos fechas. Lo corregido de un fijo sustituye a esa vez. */
export function itemsBetween(data: PersonalData, from: string, to: string, today: string): Item[] {
  const fixedOnce = new Set(data.entries.filter((e) => e.fixed_id).map((e) => `${e.fixed_id}:${e.fixed_on}`));
  const own = data.entries
    .filter((e) => e.on_date >= from && e.on_date <= to)
    .map((e) => ({
      key: `apunte:${e.id}`,
      kind: e.kind,
      title: e.concept,
      category: e.category,
      cents: e.amount_cents,
      currency: e.currency,
      date: e.on_date,
      done: e.on_date <= today,
      entryId: e.id,
      fixedId: e.fixed_id,
      fixedOn: e.fixed_on,
    }));
  const repeated = data.fixed.flatMap((f) =>
    fixedDates(f, from, to)
      .filter((date) => !fixedOnce.has(`${f.id}:${date}`))
      .map((date) => ({
        key: `fijo:${f.id}:${date}`,
        kind: f.kind,
        title: f.concept,
        category: f.category,
        cents: f.amount_cents,
        currency: f.currency,
        date,
        done: date <= today,
        entryId: null,
        fixedId: f.id,
        fixedOn: date,
      })),
  );
  return [...own, ...repeated].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/** La parte de quien mira en un grupo durante un mes. Solo cuenta lo aceptado. */
export interface GroupPart {
  id: string;
  name: string;
  spent: number;
  /** Su parte de los recibos del grupo que aún no han llegado este mes. */
  coming: number;
  /** Su parte de lo que espera una decisión: no cuenta en ningún total. */
  waiting: number;
  byCategory: Map<string, number>;
}

function groupPart({ group, expenses, rules }: Slice, userId: string | null, month: string): GroupPart | null {
  const me = myMember(group, userId)?.id;
  if (!me) return null;
  const part: GroupPart = { id: group.id, name: group.name, spent: 0, coming: 0, waiting: 0, byCategory: new Map() };
  const add = (category: string | null, cents: number) => {
    const key = category ?? 'otros';
    part.byCategory.set(key, (part.byCategory.get(key) ?? 0) + cents);
  };
  for (const e of inPeriod(expenses, month)) {
    const mine = e.shares.find((s) => s.member_id === me)?.amount_cents ?? 0;
    if (e.status === 'accepted') {
      part.spent += mine;
      add(e.category, mine);
    } else if (e.status === 'pending') part.waiting += mine;
  }
  const live = new Set(group.members.filter((m) => !m.left_at).map((m) => m.id));
  const category = new Map(rules.map((r) => [r.id, r.category]));
  for (const r of comingReceipts(rules, live, me, lastDay(month))) {
    if (r.date < month) continue;
    part.coming += r.mine;
    add(category.get(r.key.slice(0, r.key.lastIndexOf(':'))) ?? null, r.mine);
  }
  return part;
}

export interface MonthView {
  currency: string;
  income: Item[];
  /** Gastos propios cuyo día ya ha llegado, y los que faltan. */
  done: Item[];
  coming: Item[];
  groups: GroupPart[];
  aside: { goal: MyGoal; cents: number }[];
  sums: { in: number; spent: number; coming: number; out: number; aside: number; left: number; waiting: number };
  /** De lo que entra, lo que aún no ha llegado. */
  expected: number;
  byCategory: { category: string; cents: number }[];
  empty: boolean;
}

export function monthView(
  data: PersonalData,
  slices: readonly Slice[],
  { userId, month, today, currency }: { userId: string | null; month: string; today: string; currency: string },
): MonthView {
  const items = itemsBetween(data, month, lastDay(month), today).filter((i) => i.currency === currency);
  const income = items.filter((i) => i.kind === 'ingreso');
  const costs = items.filter((i) => i.kind === 'gasto');
  const done = costs.filter((i) => i.done);
  const coming = costs.filter((i) => !i.done);
  const groups = slices
    .filter((s) => s.group.currency === currency)
    .map((s) => groupPart(s, userId, month))
    .filter((g): g is GroupPart => Boolean(g && (g.spent || g.coming || g.waiting)))
    .sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name));
  const aside = data.goals
    .filter((g) => g.currency === currency)
    .map((goal) => ({
      goal,
      cents: sumCents(
        data.aside.filter((a) => a.goal_id === goal.id && monthOf(a.on_date) === month).map((a) => a.amount_cents),
      ),
    }))
    .filter((a) => a.cents !== 0);

  const total = (list: readonly Item[]) => sumCents(list.map((i) => i.cents));
  const entra = total(income);
  const spent = total(done) + sumCents(groups.map((g) => g.spent));
  const later = total(coming) + sumCents(groups.map((g) => g.coming));
  const kept = sumCents(aside.map((a) => a.cents));

  const sum = new Map<string, number>();
  const add = (category: string, cents: number) => sum.set(category, (sum.get(category) ?? 0) + cents);
  for (const i of costs) add(i.category ?? 'otros', i.cents);
  for (const g of groups) for (const [category, cents] of g.byCategory) add(category, cents);

  return {
    currency,
    income,
    done,
    coming,
    groups,
    aside,
    sums: {
      in: entra,
      spent,
      coming: later,
      out: spent + later,
      aside: kept,
      left: entra - spent - later - kept,
      waiting: sumCents(groups.map((g) => g.waiting)),
    },
    expected: total(income.filter((i) => !i.done)),
    byCategory: [...sum]
      .filter(([, cents]) => cents > 0)
      .map(([category, cents]) => ({ category, cents }))
      .sort((a, b) => b.cents - a.cents || a.category.localeCompare(b.category)),
    empty: !items.length && !groups.length && !aside.length,
  };
}

/**
 * La cifra que manda. Si sale más de lo que entra se dice esa diferencia, la misma que enseñan las barras; lo apartado
 * para metas no es un gasto, y cuando es lo único que no cabe, se dice así.
 */
export function leadOf({ in: entra, out, left }: MonthView['sums']): {
  kind: 'left' | 'even' | 'over' | 'aside';
  cents: number;
} {
  if (left < 0) return out > entra ? { kind: 'over', cents: out - entra } : { kind: 'aside', cents: -left };
  return left === 0 && out === entra ? { kind: 'even', cents: 0 } : { kind: 'left', cents: left };
}

/** Lo que se puede gastar al día de aquí a fin de mes, hoy incluido, hacia abajo. Null si no queda o no es este mes. */
export function perDay(left: number, month: string, today: string): number | null {
  if (monthOf(today) !== month || left <= 0) return null;
  return Math.floor(left / (daysBetween(today, lastDay(month)) + 1));
}

/** Divisas con algo suyo: primero en la que cobra, después la que más usa. Nunca se convierten ni se suman entre sí. */
export function currenciesOf(data: PersonalData, slices: readonly Slice[]): string[] {
  const weight = new Map<string, number>();
  const add = (currency: string, w: number) => weight.set(currency, (weight.get(currency) ?? 0) + w);
  for (const x of [...data.fixed, ...data.entries]) add(x.currency, x.kind === 'ingreso' ? 1_000_000 : 1);
  for (const g of data.goals) if (!g.archived) add(g.currency, 1);
  for (const s of slices) add(s.group.currency, 1);
  const list = [...weight].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
  return list.length ? list : ['EUR'];
}

export interface FixedRow {
  key: string;
  title: string;
  kind: 'gasto' | 'ingreso';
  every: Every;
  cents: number;
  /** Lo que supone al mes, redondeado al céntimo: es una media, no un cobro. */
  monthly: number;
  next: string;
  fixedId: string | null;
  group: { id: string; name: string } | null;
}

export const monthlyCents = (cents: number, every: Every) =>
  Math.round(every === 'semana' ? (cents * 52) / 12 : cents / MONTHS[every]);

/** Lo que se repite y sigue en marcha: lo suyo y su parte de los recibos de los grupos. */
export function fixedRows(
  data: PersonalData,
  slices: readonly Slice[],
  { userId, today, currency }: { userId: string | null; today: string; currency: string },
): FixedRow[] {
  const own = data.fixed.flatMap((f): FixedRow[] => {
    const next = f.currency === currency ? nextDate(f, today) : null;
    if (!next) return [];
    const monthly = monthlyCents(f.amount_cents, f.every);
    return [
      {
        key: f.id,
        title: f.concept,
        kind: f.kind,
        every: f.every,
        cents: f.amount_cents,
        monthly,
        next,
        fixedId: f.id,
        group: null,
      },
    ];
  });
  const shared = slices.flatMap(({ group, rules }) => {
    const me = group.currency === currency ? myMember(group, userId)?.id : null;
    if (!me) return [];
    const live = new Set(group.members.filter((m) => !m.left_at).map((m) => m.id));
    return rules.flatMap((r): FixedRow[] => {
      const mine = r.active && live.has(r.payer_member) ? (recurringSplit(r, live)[me] ?? 0) : 0;
      if (!mine) return [];
      const every = OF_GROUP[r.frequency];
      return [
        {
          key: `${group.id}:${r.id}`,
          title: r.description,
          kind: 'gasto',
          every,
          cents: mine,
          monthly: monthlyCents(mine, every),
          next: r.next_on,
          fixedId: null,
          group: { id: group.id, name: group.name },
        },
      ];
    });
  });
  return [...own, ...shared].sort((a, b) => b.monthly - a.monthly || a.title.localeCompare(b.title));
}

/** Los últimos meses con algo apuntado, del más antiguo al de hoy. */
export function yearView(
  data: PersonalData,
  slices: readonly Slice[],
  who: { userId: string | null; today: string; currency: string },
  count = 12,
): { months: { month: string; in: number; out: number; left: number }[]; average: number | null; closed: number } {
  const now = monthOf(who.today);
  const all = Array.from({ length: count }, (_, i) => shiftMonth(now, i - count + 1)).map((month) => {
    const { sums, empty } = monthView(data, slices, { ...who, month });
    // Lo apartado también se ha quedado contigo: aquí no resta.
    return { month, in: sums.in, out: sums.out, left: sums.in - sums.out, empty };
  });
  const first = all.findIndex((m) => !m.empty);
  const months = first < 0 ? [] : all.slice(first).map(({ month, in: i, out, left }) => ({ month, in: i, out, left }));
  // La media solo mira meses acabados y con ingresos: sin ellos, «lo que queda» no dice nada.
  const closed = months.filter((m) => m.month < now && m.in > 0);
  return {
    months,
    average: closed.length ? Math.round(sumCents(closed.map((m) => m.left)) / closed.length) : null,
    closed: closed.length,
  };
}

/** Lo que falta apartar cada mes para llegar a tiempo, hacia arriba. Null sin fecha, con la fecha pasada o ya reunido. */
export function pace(goal: Pick<MyGoal, 'target_cents' | 'saved_cents' | 'by_date'>, today: string): number | null {
  const left = goal.target_cents - goal.saved_cents;
  if (!goal.by_date || goal.by_date < today || left <= 0) return null;
  const [y, m] = today.split('-').map(Number);
  const [ty, tm] = goal.by_date.split('-').map(Number);
  return Math.ceil(left / ((ty - y) * 12 + tm - m + 1));
}
