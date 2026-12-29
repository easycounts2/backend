import { locale, t } from '@/i18n';

import type { GroupKind, MemberRole } from './types';

/** Divisas que ofrece la app (ISO 4217). La base de datos acepta cualquier código de 3 letras. */
export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'MXN', 'ARS', 'COP', 'CLP'] as const;

/** Los cinco que se ofrecen de entrada, en este orden (Sergio, 29/12). */
export const FIRST_KINDS: readonly GroupKind[] = ['familia', 'pareja', 'coparentalidad', 'piso', 'viaje'];
/** Detrás de «Más opciones». */
export const MORE_KINDS: readonly GroupKind[] = ['amigos', 'evento', 'otro'];
export const GROUP_KINDS: readonly GroupKind[] = [...FIRST_KINDS, ...MORE_KINDS];

const option = (k: GroupKind) => ({ value: k, label: t.groups.kinds[k] });
export const firstOptions = FIRST_KINDS.map(option);
export const kindOptions = GROUP_KINDS.map(option);

export const roleLabel = (r: MemberRole) => t.groups.roles[r];

/** Formato corto de fecha para caducidades: «28 dic». */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}
