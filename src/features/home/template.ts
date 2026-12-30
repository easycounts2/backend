import type { GroupKind } from '@/features/groups/types';

/** Las pestañas son las mismas en todos los grupos: se aprenden una vez. «Recibos», solo donde los hay. */
export type TabKey = 'now' | 'receipts' | 'agreement';
/** Lo propio de cada tipo: tiene su pantalla y se llega desde «Más» o desde su tarjeta. */
export type PanelKey = 'review' | 'goals' | 'children' | 'days' | 'spend';
export type CardKey =
  | 'decide'
  | 'receipt'
  | 'review'
  | 'goal'
  | 'permissions'
  | 'report'
  | 'balances'
  | 'budget'
  | 'share'
  | 'day'
  | 'last'
  | 'spend';

export interface Template {
  /** Se cuenta mes a mes, o todo seguido (un viaje no va por meses). */
  period: 'month' | 'all';
  tabs: readonly TabKey[];
  /** Lo que este tipo lleva en «Más», además de lo que llevan todos. */
  more: readonly PanelKey[];
  cards: readonly [CardKey, CardKey, CardKey, CardKey];
  /** Aceptar de un toque todo lo que se ve. Entre dos casas, no: se revisa uno a uno. */
  acceptAll: boolean;
}

const MONTHLY = ['now', 'receipts', 'agreement'] as const;
const OPEN = ['now', 'agreement'] as const;

/**
 * La misma portada para todos los grupos, con lo que cambia según para qué es. Cada tipo contesta primero a su
 * pregunta; ninguno repite la plantilla de otro. Entre dos casas no se empuja (docs/REGLAS_PRODUCTO.md, 12).
 */
export const TEMPLATES: Record<GroupKind, Template> = {
  // Juntos: el mes, el repaso y las metas.
  pareja: {
    period: 'month',
    tabs: MONTHLY,
    more: ['review', 'goals'],
    cards: ['decide', 'receipt', 'review', 'goal'],
    acceptAll: true,
  },
  // Dos casas: cada hijo, los permisos y todo por escrito. Sin metas ni repaso.
  coparentalidad: {
    period: 'month',
    tabs: MONTHLY,
    more: ['children'],
    cards: ['decide', 'permissions', 'receipt', 'report'],
    acceptAll: false,
  },
  // Lo que cansa del piso son los recibos: van en la primera fila de tarjetas.
  piso: {
    period: 'month',
    tabs: MONTHLY,
    more: [],
    cards: ['decide', 'receipt', 'share', 'balances'],
    acceptAll: true,
  },
  // Cuánto queréis gastar y para qué ahorráis.
  familia: {
    period: 'month',
    tabs: MONTHLY,
    more: ['goals'],
    cards: ['decide', 'budget', 'receipt', 'goal'],
    acceptAll: true,
  },
  // No va por meses: va día a día.
  viaje: {
    period: 'all',
    tabs: OPEN,
    more: ['days', 'goals'],
    cards: ['decide', 'day', 'share', 'balances'],
    acceptAll: true,
  },
  // Por quedadas, y lo último a mano.
  amigos: {
    period: 'all',
    tabs: OPEN,
    more: ['days'],
    cards: ['decide', 'last', 'share', 'balances'],
    acceptAll: true,
  },
  // Una sola fecha: importa en qué se va el dinero.
  evento: {
    period: 'all',
    tabs: OPEN,
    more: ['spend', 'goals'],
    cards: ['decide', 'spend', 'share', 'balances'],
    acceptAll: true,
  },
  // Sin suponer nada: saldo, partes y categorías.
  otro: {
    period: 'month',
    tabs: MONTHLY,
    more: ['spend'],
    cards: ['decide', 'balances', 'share', 'receipt'],
    acceptAll: true,
  },
};

export const templateOf = (kind: GroupKind): Template => TEMPLATES[kind] ?? TEMPLATES.otro;
