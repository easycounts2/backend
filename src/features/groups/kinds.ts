import { locale, t } from '@/i18n';

import type { GroupKind, MemberRole } from './types';

/** Divisas que ofrece la app (ISO 4217). La base de datos acepta cualquier código de 3 letras. */
export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'MXN', 'ARS', 'COP', 'CLP'] as const;

export const GROUP_KINDS: GroupKind[] = ['pareja', 'piso', 'viaje', 'coparentalidad', 'familia', 'amigos', 'otro'];

export const kindOptions = GROUP_KINDS.map((k) => ({ value: k, label: t.groups.kinds[k] }));

/**
 * Lo que se ofrece al empezar; el resto, en «Más opciones» (Sergio, 27/12). Falta «Finanzas personales», la primera de
 * las cuatro: entra aquí cuando exista. No se enseña una opción que no funciona.
 */
export const FIRST_KINDS: readonly GroupKind[] = ['pareja', 'piso', 'coparentalidad'];

export const roleLabel = (r: MemberRole) => t.groups.roles[r];

/** Formato corto de fecha para caducidades: «28 dic». */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}
