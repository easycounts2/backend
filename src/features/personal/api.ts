import { GroupError } from '@/features/groups/api';
import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';

import type { Every, MoneyKind, PersonalData } from './types';

type Fn =
  | 'mis_finanzas'
  | 'guardar_apunte'
  | 'borrar_apunte'
  | 'guardar_fijo'
  | 'parar_fijo'
  | 'borrar_fijo'
  | 'guardar_limite'
  | 'guardar_mi_meta'
  | 'apartar_en_mi_meta'
  | 'quitar_mi_meta';

async function run<T>(name: Fn, args: object = {}): Promise<T> {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  const { data, error } = await supabase.rpc(name, args as never);
  if (error) throw error;
  return data as T;
}

/** Clave de la copia sin conexión, la misma en Yo, Finanzas y Calendario. */
export const PERSONAL_KEY = 'personal';

/** Todo lo personal de quien tiene la sesión. El servidor no da lo de nadie más. */
export const loadPersonal = () => run<PersonalData>('mis_finanzas');

export interface EntryInput {
  kind: MoneyKind;
  concept: string;
  cents: number;
  currency: string;
  category: string | null;
  date: string;
}
const common = (x: EntryInput) => ({
  p_kind: x.kind,
  p_concept: x.concept,
  p_amount_cents: x.cents,
  p_category: x.kind === 'gasto' ? x.category : null,
  p_currency: x.currency,
});

export const saveEntry = (x: EntryInput, id: string | null, key: string) =>
  run<string>('guardar_apunte', { ...common(x), p_date: x.date, p_id: id, p_client_key: key });
/** Lo que fue una vez de un fijo. Cero: esa vez no hubo. */
export const saveOnce = (x: EntryInput, fixedId: string, fixedOn: string) =>
  run<string>('guardar_apunte', { ...common(x), p_date: x.date, p_fixed: fixedId, p_fixed_on: fixedOn });
export const removeEntry = (id: string) => run<null>('borrar_apunte', { p_id: id });

/** Cambiarlo vale desde `from`: lo anterior se queda como fue. */
export const saveFixed = (x: EntryInput, every: Every, from: string, id: string | null, key: string) =>
  run<string>('guardar_fijo', {
    ...common(x),
    p_every: every,
    p_anchor: x.date,
    p_from: from,
    p_id: id,
    p_client_key: key,
  });
/** Último día que cuenta; null lo vuelve a poner en marcha. */
export const stopFixed = (id: string, until: string | null) => run<null>('parar_fijo', { p_id: id, p_until: until });
export const removeFixed = (id: string) => run<null>('borrar_fijo', { p_id: id });

export const saveLimit = (category: string, currency: string, cents: number | null) =>
  run<null>('guardar_limite', { p_category: category, p_amount_cents: cents, p_currency: currency });

export const saveMyGoal = (
  x: { name: string; cents: number; by: string | null; currency: string },
  id: string | null,
  key: string,
) =>
  run<string>('guardar_mi_meta', {
    p_name: x.name,
    p_target_cents: x.cents,
    p_by: x.by,
    p_currency: x.currency,
    p_id: id,
    p_client_key: key,
  });
/** Negativo saca, y nunca más de lo que hay. No mueve dinero. */
export const setAside = (id: string, cents: number, date: string, key: string) =>
  run<null>('apartar_en_mi_meta', { p_id: id, p_amount_cents: cents, p_date: date, p_client_key: key });
export const removeMyGoal = (id: string, back = false) => run<null>('quitar_mi_meta', { p_id: id, p_back: back });
