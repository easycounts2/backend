/** Cómo se dice cada cosa del calendario y a dónde lleva. */
import type { Href } from 'expo-router';

import { monthHead, monthName, weekday } from '@/features/home/words';
import { t } from '@/i18n';

import { rangeOf, type View } from './dates';
import type { CalEvent } from './events';

const c = () => t.calendar;
const short = (day: string) => t.home.monthsShort[Number(day.slice(5, 7)) - 1];

/** «Diciembre», «14–20 dic», «28 dic – 3 ene», «2026». */
export function periodTitle(view: View, day: string, today: string): string {
  if (view === 'ano') return day.slice(0, 4);
  if (view === 'mes') return monthHead(day, today);
  const { from, to } = rangeOf('semana', day);
  const [a, b] = [Number(from.slice(8)), Number(to.slice(8))];
  return from.slice(0, 7) === to.slice(0, 7) ? `${a}–${b} ${short(to)}` : `${a} ${short(from)} – ${b} ${short(to)}`;
}

/** «Hoy, viernes 18», «Martes 22», «Martes 3 de marzo de 2027» si no es del mes ni del año de hoy. */
export function dayTitle(day: string, today: string): string {
  const name = `${weekday(day)} ${Number(day.slice(8))}`;
  if (day === today) return `${t.home.today}, ${name[0].toLowerCase()}${name.slice(1)}`;
  return name;
}
/** Con mes, para quien no ve la cuadrícula. */
export const dayFull = (day: string) =>
  t.calendar.fullDay(weekday(day).toLowerCase(), Number(day.slice(8)), monthName(day));

export interface Said {
  title: string;
  detail: string;
  href: Href;
}
export function say(e: CalEvent): Said {
  const at = (more: string | null) => [e.group, more].filter(Boolean).join(' · ');
  const expense = (id: string): Href => ({
    pathname: '/grupos/[id]/gasto/[expenseId]',
    params: { id: e.groupId, expenseId: id },
  });
  switch (e.type) {
    case 'expense':
      return { title: e.title, detail: at(null), href: expense(e.expenseId) };
    case 'deadline':
      return { title: e.title, detail: at(c().deadline), href: expense(e.expenseId) };
    case 'document':
      return { title: e.title, detail: at(c().document), href: expense(e.expenseId) };
    case 'receipt':
      return {
        title: e.title,
        detail: at(e.iPay ? c().youPay : c().pays(e.payer)),
        href: { pathname: '/grupos/[id]/recurrentes', params: { id: e.groupId } },
      };
    case 'payment':
      return {
        title: e.toMe ? c().paidYou(e.other) : c().youPaid(e.other),
        detail: at(e.todo ? c().toConfirm : null),
        href: { pathname: '/grupos/[id]/saldos', params: { id: e.groupId } },
      };
    case 'review':
      return {
        title: c().review,
        detail: at(null),
        href: { pathname: '/grupos/[id]/parte/[parte]', params: { id: e.groupId, parte: 'review' } },
      };
    case 'personal':
      return {
        title: e.title,
        detail: [c().personal, e.entry === 'ingreso' ? c().income : e.entry === 'meta' ? c().goal : null]
          .filter(Boolean)
          .join(' · '),
        href: e.href as Href,
      };
  }
}
