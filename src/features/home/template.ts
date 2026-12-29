import type { GroupKind } from '@/features/groups/types';

export type TabKey = 'now' | 'agreement' | 'review' | 'goals' | 'children' | 'report' | 'balances' | 'budget';
export type CardKey =
  'decide' | 'receipt' | 'review' | 'goal' | 'permissions' | 'report' | 'balances' | 'budget' | 'share';

export interface Template {
  /** Se cuenta mes a mes, o todo seguido (un viaje no va por meses). */
  period: 'month' | 'all';
  tabs: readonly [TabKey, TabKey, TabKey, TabKey];
  cards: readonly [CardKey, CardKey, CardKey, CardKey];
  /** Aceptar de un toque todo lo que se ve. Entre dos casas, no: se revisa uno a uno. */
  acceptAll: boolean;
}

/**
 * La misma portada para todos los grupos, con lo que cambia según para qué es. Pareja: juntos, repaso y metas.
 * Coparentalidad: hijos, permisos e informe, sin metas ni repaso y sin empujar (docs/REGLAS_PRODUCTO.md, 12).
 */
export const TEMPLATES: Record<GroupKind, Template> = {
  pareja: {
    period: 'month',
    tabs: ['now', 'agreement', 'review', 'goals'],
    cards: ['decide', 'receipt', 'review', 'goal'],
    acceptAll: true,
  },
  coparentalidad: {
    period: 'month',
    tabs: ['now', 'agreement', 'children', 'report'],
    cards: ['decide', 'receipt', 'permissions', 'report'],
    acceptAll: false,
  },
  piso: {
    period: 'month',
    tabs: ['now', 'agreement', 'balances', 'review'],
    cards: ['decide', 'receipt', 'balances', 'review'],
    acceptAll: true,
  },
  familia: {
    period: 'month',
    tabs: ['now', 'agreement', 'budget', 'goals'],
    cards: ['decide', 'receipt', 'budget', 'goal'],
    acceptAll: true,
  },
  viaje: {
    period: 'all',
    tabs: ['now', 'balances', 'goals', 'agreement'],
    cards: ['decide', 'share', 'balances', 'goal'],
    acceptAll: true,
  },
  amigos: {
    period: 'all',
    tabs: ['now', 'balances', 'goals', 'agreement'],
    cards: ['decide', 'share', 'balances', 'goal'],
    acceptAll: true,
  },
  evento: {
    period: 'all',
    tabs: ['now', 'balances', 'goals', 'agreement'],
    cards: ['decide', 'share', 'balances', 'goal'],
    acceptAll: true,
  },
  otro: {
    period: 'month',
    tabs: ['now', 'agreement', 'balances', 'review'],
    cards: ['decide', 'receipt', 'balances', 'review'],
    acceptAll: true,
  },
};

export const templateOf = (kind: GroupKind): Template => TEMPLATES[kind] ?? TEMPLATES.otro;
