/**
 * El reparto por cosas, escrito en la nota: así quien tiene que aceptar ve qué era cada cosa y para quién.
 * La base guarda los importes de cada persona, no las cosas.
 */
import { formatCents, parseAmount } from '@/domain';
import { t } from '@/i18n';

import type { SplitItem } from './draft';

export const NOTE_MAX = 500;

/** La línea que añadimos nosotros, en cualquiera de los dos idiomas. */
const OURS = /(^|\n)(Desglose|Breakdown): [^\n]*/g;

/** La nota sin el desglose de antes: si el reparto cambia, aquel ya no es verdad. */
export const withoutBreakdown = (note: string) => note.replace(OURS, '').trim();

export function withBreakdown(
  note: string,
  items: readonly SplitItem[],
  participants: readonly string[],
  name: (memberId: string) => string,
  currency: string,
): string {
  const b = t.expenses.form.items;
  const written = withoutBreakdown(note);
  const lines = items
    .filter((x) => (parseAmount(x.amount) ?? 0) > 0)
    .map((x) => {
      const who = x.who?.filter((id) => participants.includes(id)) ?? [];
      const all = !who.length || who.length === participants.length;
      const label = x.name.replace(/\s+/g, ' ').trim() || b.unnamed;
      return `${label} ${formatCents(parseAmount(x.amount)!, currency)} (${all ? b.all : who.map(name).join(', ')})`;
    });
  if (!lines.length) return written;
  const room = NOTE_MAX - (written ? written.length + 1 : 0);
  for (let n = lines.length; n > 0; n--) {
    const left = lines.length - n;
    const line = `${b.note}: ${lines.slice(0, n).join(' · ')}${left ? ` · ${b.others(left)}` : ''}`;
    if (line.length <= room) return written ? `${written}\n${line}` : line;
  }
  return written;
}
