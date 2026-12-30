/** Cómo se dicen las fechas, los titulares y el saldo en la portada de un grupo. */
import { netOf, suggestedTransfers } from '@/features/expenses/rules';
import type { BalanceRow, Expense } from '@/features/expenses/types';
import type { GroupKind } from '@/features/groups/types';
import { allSquare } from '@/features/ledger/standing';
import { t } from '@/i18n';

import { daysBetween, type Receipt } from './month';
import { type PanelKey, type TabKey, templateOf } from './template';

const capital = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`;
/** El mes dentro de una frase: «noviembre». */
export const monthName = (month: string) => t.planning.months[Number(month.slice(5, 7)) - 1];
/** «Diciembre», y con el año si no es el de hoy. */
export const monthHead = (month: string, today: string) =>
  `${capital(monthName(month))}${month.slice(0, 4) === today.slice(0, 4) ? '' : ` ${month.slice(0, 4)}`}`;

/** «Hoy», «Ayer», «Martes 22» si cae a menos de dos semanas; si no, «3 nov». */
export function dayWords(date: string, today: string): string {
  const diff = daysBetween(today, date);
  if (diff === 0) return t.home.today;
  if (diff === -1) return t.home.yesterday;
  if (diff === 1) return t.home.tomorrow;
  const day = Number(date.slice(8, 10));
  if (Math.abs(diff) < 14) return `${weekday(date)} ${day}`;
  const year = date.slice(0, 4) === today.slice(0, 4) || Math.abs(diff) < 180 ? '' : ` ${date.slice(0, 4)}`;
  return `${day} ${t.home.monthsShort[Number(date.slice(5, 7)) - 1]}${year}`;
}
export const weekday = (date: string) =>
  capital(t.home.weekdays[(new Date(`${date.slice(0, 10)}T00:00:00Z`).getUTCDay() + 6) % 7]);

/** «1.404 €»: en un titular sobran los ceros. Nunca redondea: con céntimos, se dicen. */
export const whole = (amount: string) => amount.replace(/[.,]00(?!\d)/, '');

/** El titular: lo aceptado del periodo. */
export function headline(
  kind: GroupKind,
  sum: { total: number; count: number },
  show: (cents: number) => string,
  all: boolean,
): string {
  const h = t.home;
  if (!sum.count) return all ? h.headNoneAll : h.headNone;
  return (h.head[kind] ?? h.head.otro)(whole(show(sum.total)));
}

/** Los pagos que me dejarían al día. */
export const myTransfers = (balances: readonly BalanceRow[], me: string | null | undefined) =>
  suggestedTransfers(balances).filter((x) => x.from === me || x.to === me);

export interface Standing {
  say: string;
  /** Va aparte y en grande. Null: no hay importe que decir. */
  cents: number | null;
  hint: string | null;
}

/**
 * Tu saldo en una frase: quién debe a quién. «En paz» solo si nadie debe nada y no queda nada por decidir. Entre
 * dos casas se dice el saldo, sin hablar de quién le pasa a quién.
 */
export function standing(
  kind: GroupKind,
  balances: readonly BalanceRow[],
  expenses: readonly Expense[],
  me: { id: string; watching: boolean } | null,
  nameOf: (id: string) => string,
): Standing {
  const s = t.home.standing;
  const calm = kind === 'coparentalidad';
  const only = (say: string, hint: string | null = null): Standing => ({ say, cents: null, hint });
  if (!expenses.some((e) => e.status !== 'rejected') && balances.every((b) => b.net_cents === 0))
    return only(s.none, s.noneHint);
  const net = netOf(balances, me?.id);
  if (net !== 0) {
    const mine = myTransfers(balances, me?.id);
    const people = mine.map((x) => nameOf(net > 0 ? x.from : x.to));
    const many = (none: string, two: (a: string, b: string) => string, some: (n: number) => string) =>
      people.length === 2 ? two(people[0], people[1]) : people.length > 2 ? some(people.length) : none;
    const other = mine.length === 1 ? nameOf(net > 0 ? mine[0].from : mine[0].to) : null;
    const say =
      net > 0
        ? calm
          ? s.calmToMe
          : other
            ? s.toMe(other)
            : many(s.toMeMany, s.toMeTwo, s.toMeSome)
        : other
          ? calm
            ? s.calmFromMe(other)
            : s.fromMe(other)
          : calm
            ? s.fromMeMany
            : many(s.fromMeMany, s.fromMeTwo, s.fromMeSome);
    return { say, cents: Math.abs(net), hint: null };
  }
  const left = suggestedTransfers(balances).length;
  if (left) return me && !me.watching ? only(s.mineEven, s.left(left)) : only(s.watch(left), s.watchHint);
  return allSquare(balances, expenses) ? only(calm ? s.calmEven : s.even, s.evenHint) : only(s.soFar, s.soFarHint);
}

/** Cómo se llama en este tipo de grupo: los días de unos amigos son quedadas. */
export const partLabel = (kind: GroupKind, k: TabKey | PanelKey): string =>
  k === 'days' && kind === 'amigos' ? t.home.outings.tab : t.home.tabs[k];

/** «Quedan 2 recibos este mes» y cuánto le toca a cada cual. */
export function receiptsHead(
  coming: readonly Receipt[],
  p: { me: string | null | undefined; month: string; current: string; only: string | null; any: boolean },
  show: (cents: number) => string,
): { head: string; intro: string | null } {
  const c = t.home.receipts;
  const here = p.month === p.current;
  if (!coming.length) return { head: here ? c.noneLeft : c.noneIn(monthName(p.month)), intro: p.any ? null : c.empty };
  const sum = (xs: readonly Receipt[]) => xs.reduce((a, x) => a + x.cents, 0);
  const total = sum(coming);
  const mine = sum(coming.filter((x) => x.payer === p.me));
  const intro =
    mine === total
      ? c.sumMine(show(total))
      : mine === 0
        ? p.only
          ? c.sumTheirs(show(total), p.only)
          : c.sum(show(total))
        : c.sumBoth(show(total), show(mine), show(total - mine), p.only ?? c.rest);
  return { head: here ? c.left(coming.length) : c.leftIn(coming.length, monthName(p.month)), intro };
}

/** Lo que trae cada tipo, para elegir al crear el grupo. */
export const templateBrings = (kind: GroupKind) =>
  [...templateOf(kind).tabs.slice(1), ...templateOf(kind).more].map((k) => partLabel(kind, k));
