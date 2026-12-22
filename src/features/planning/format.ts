import { t } from '@/i18n';

/** «noviembre 2026» a partir de AAAA-MM-01. */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${t.planning.months[m - 1]} ${y}`;
}

/** «Diciembre» como titular de un bloque; con el año solo si no es este. */
export function monthTitle(month: string, today = new Date()): string {
  const [y, m] = month.split('-').map(Number);
  const name = t.planning.months[m - 1];
  return `${name[0].toUpperCase()}${name.slice(1)}${y === today.getFullYear() ? '' : ` ${y}`}`;
}
