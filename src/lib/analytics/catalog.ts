/**
 * Catálogo cerrado de eventos de producto. Es la única lista de lo que la app puede medir.
 *
 * Regla de privacidad (prompt «mejor app global», fase 1): nunca importes, conceptos, nombres,
 * emails, identificadores de grupo o de persona, ni texto libre. Cada propiedad es un valor de una
 * lista cerrada, un sí/no o una duración redondeada a un tramo. Lo que no está aquí no se envía.
 */

/** Tramos de duración en segundos. Se envía el tramo, nunca el valor exacto. */
export const DURATION_BUCKETS = [10, 30, 60, 90, 180, 600] as const;

type Spec = readonly string[] | 'bool' | 'duration';

const template = ['coparenting', 'couple', 'flat', 'family', 'trip', 'friends', 'other'] as const;
const method = ['email', 'google', 'apple', 'passkey'] as const;
const role = ['admin', 'member', 'observer'] as const;
/** Segundo de la entrada (0–16) en el que se pulsa «Saltar». */
const filmSecond = ['0','1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16'] as const; // prettier-ignore
const filmMode = ['film', 'native', 'still'] as const;

export const EVENTS = {
  /** Descubrimiento y demo (4.1). */
  welcome_viewed: { lang: ['es', 'en'] },
  demo_opened: {},
  /** Registro (4.2). */
  signup_started: { method },
  signup_completed: { method, duration: 'duration' },
  /** Entrada: qué versión se vio, si se acabó o en qué segundo se saltó. Solo la primera vez, no al reabrirla. */
  film_started: { mode: filmMode },
  film_completed: { mode: filmMode },
  film_skipped: { mode: filmMode, second: filmSecond },
  /** Onboarding (4.3): tres preguntas, todas saltables. */
  onboarding_answered: {
    step: ['who', 'split', 'start'],
    answer: [...template, 'equal', 'percent', 'shares', 'exact', 'manual', 'bank'],
    skipped: 'bool',
  },
  onboarding_completed: { template, skipped_all: 'bool', duration: 'duration' },
  /** Primer grupo e invitación (4.4). */
  group_created: { template, first: 'bool', film: ['completed', 'skipped', 'none'] },
  invite_shared: { channel: ['link', 'qr', 'system'], role },
  invite_accepted: { role },
  /** Primer gasto (4.5) y gastos en general. */
  expense_created: {
    first: 'bool',
    split: ['equal', 'percent', 'shares', 'exact'],
    payers: ['one', 'many'],
    source: ['manual', 'bank', 'recurring', 'import'],
    receipt: 'bool',
    duration: 'duration',
  },
  /** Aprobación (4.9). */
  expense_decided: { decision: ['accepted', 'rejected'], first: 'bool' },
  /** Liquidación (4.11). */
  settlement_recorded: { method: ['efectivo', 'bizum', 'transferencia', 'tarjeta', 'otro'], duration: 'duration' },
  settlement_confirmed: {},
  /** Retención (4.12): una apertura por día como mucho (lo decide la cola). */
  app_opened: { theme: ['light', 'dark'] },
  /** Exportación (4.14). */
  export_done: { format: ['csv', 'pdf'], duration: 'duration' },
  /** Baja (4.15). La razón es opcional y de lista cerrada. */
  account_deleted: { reason: ['not_needed', 'privacy', 'price', 'other', 'none'] },
} as const satisfies Record<string, Record<string, Spec>>;

export type EventName = keyof typeof EVENTS;

type PropValue<S> = S extends readonly (infer V)[]
  ? V
  : S extends 'bool'
    ? boolean
    : S extends 'duration'
      ? number
      : never;

/** Propiedades admitidas de cada evento; todas opcionales. La duración se pasa en milisegundos. */
export type EventProps<N extends EventName> = { [K in keyof (typeof EVENTS)[N]]?: PropValue<(typeof EVENTS)[N][K]> };

/** Lo que de verdad se guarda y se enviaría: solo cadenas de lista cerrada y sí/no. */
export type CleanProps = Record<string, string | boolean>;

export function bucketDuration(ms: number): string {
  const s = ms / 1000;
  for (const b of DURATION_BUCKETS) if (s < b) return `<${b}s`;
  return `>=${DURATION_BUCKETS[DURATION_BUCKETS.length - 1]}s`;
}

/**
 * Limpia las propiedades contra el catálogo. Descarta cualquier clave desconocida y cualquier valor
 * fuera de su lista. Devuelve null si el nombre del evento no existe.
 */
export function sanitize(name: string, props: Record<string, unknown> = {}): CleanProps | null {
  if (!Object.prototype.hasOwnProperty.call(EVENTS, name)) return null;
  const spec = EVENTS[name as EventName] as Record<string, Spec>;
  const out: CleanProps = {};
  for (const [k, v] of Object.entries(props)) {
    if (!Object.prototype.hasOwnProperty.call(spec, k)) continue;
    const s = spec[k];
    if (s === 'bool') {
      if (typeof v === 'boolean') out[k] = v;
    } else if (s === 'duration') {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = bucketDuration(v);
    } else if (typeof v === 'string' && s.includes(v)) {
      out[k] = v;
    }
  }
  return out;
}
