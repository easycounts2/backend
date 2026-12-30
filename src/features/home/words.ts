/** Cómo se dicen las fechas, los titulares y el saldo en la portada de un grupo. */
import { netOf, suggestedTransfers } from '@/features/expenses/rules';
import type { BalanceRow } from '@/features/expenses/types';
import type { GroupKind } from '@/features/groups/types';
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
  past: string | null,
  all: boolean,
): string {
  const h = t.home;
  if (!sum.count) return past ? h.headNonePast(monthName(past)) : all ? h.headNoneAll : h.headNone;
  const v = whole(show(sum.total));
  return past ? h.headPast(monthName(past), v) : (h.head[kind] ?? h.head.otro)(v);
}

/** Los pagos que me dejarían al día. */
export const myTransfers = (balances: readonly BalanceRow[], me: string | null | undefined) =>
  suggestedTransfers(balances).filter((x) => x.from === me || x.to === me);

/**
 * Qué pasaría si se cerrara hoy. «Al día» solo si nadie debe nada y no queda nada por decidir. Entre dos casas
 * se dice el saldo, sin hablar de quién le pasa a quién.
 */
export function closing(
  kind: GroupKind,
  balances: readonly BalanceRow[],
  me: string | null | undefined,
  nameOf: (id: string) => string,
  show: (cents: number) => string,
  open: boolean,
): string | null {
  if (!me || !balances.length) return null;
  const net = netOf(balances, me);
  const { closing: c, calm } = t.home;
  if (net === 0) return open || balances.some((b) => b.net_cents !== 0) ? c.evenSoFar : c.even;
  const mine = myTransfers(balances, me);
  const other = mine.length === 1 ? nameOf(net > 0 ? mine[0].from : mine[0].to) : null;
  const v = show(Math.abs(net));
  if (kind === 'coparentalidad') return net > 0 ? calm.toMe(v) : other ? calm.fromMe(other, v) : calm.fromMeMany(v);
  if (net > 0) return other ? c.toMe(other, v) : c.toMeMany(v);
  return other ? c.fromMe(other, v) : c.fromMeMany(v);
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
