/** Toda fecha tiene dirección: /calendario?vista=mes&dia=2026-12-18. Los filtros, detrás; sin importes ni conceptos. */
import type { Filters } from './events';
import type { View } from './dates';

export const calendarHref = (dia: string, vista: View = 'mes', f?: Filters) => ({
  pathname: '/calendario' as const,
  params: {
    vista,
    dia: dia.slice(0, 10),
    grupos: f?.groups.join(',') ?? '',
    tipos: f?.kinds.join(',') ?? '',
  },
});
