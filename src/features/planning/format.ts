import { t } from '@/i18n';

/** «noviembre 2026» a partir de AAAA-MM-01. */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${t.planning.months[m - 1]} ${y}`;
}
