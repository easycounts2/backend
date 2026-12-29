/** Semanas, meses y años del calendario, siempre como AAAA-MM-DD. Sin horas: un día es un día en cualquier huso. */
import { lastDay, shiftMonth } from '@/features/home/month';
import { monthOf } from '@/features/planning/rules';

export const VIEWS = ['semana', 'mes', 'ano'] as const;
export type View = (typeof VIEWS)[number];
export interface Range {
  from: string;
  to: string;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(day: string, by: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return iso(new Date(Date.UTC(y, m - 1, d + by)));
}

/** Un día que existe, entre 2000 y 2099. Lo que llega en una dirección lo puede escribir cualquiera. */
export function isDay(text: unknown): text is string {
  if (typeof text !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && iso(d) === text;
}

/** El lunes de esa semana. */
export const weekStart = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
export const daysFrom = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));

/** Lo que abarca una vista en ese día, los dos extremos incluidos. */
export function rangeOf(view: View, day: string): Range {
  if (view === 'semana') return { from: weekStart(day), to: addDays(weekStart(day), 6) };
  if (view === 'mes') return { from: monthOf(day), to: lastDay(monthOf(day)) };
  return { from: `${day.slice(0, 4)}-01-01`, to: `${day.slice(0, 4)}-12-31` };
}

/** El mismo día en el periodo de al lado; el 31 cae en el último de los meses cortos. */
export function shift(view: View, day: string, by: number): string {
  if (view === 'semana') return addDays(day, 7 * by);
  const month = shiftMonth(monthOf(day), view === 'mes' ? by : 12 * by);
  const end = lastDay(month);
  const same = `${month.slice(0, 8)}${day.slice(8)}`;
  return same > end ? end : same;
}

export const within = (day: string, r: Range) => day >= r.from && day <= r.to;
