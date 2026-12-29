import { GroupError } from '@/features/groups/api';
import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';

export interface Goal {
  id: string;
  name: string;
  target_cents: number;
  /** Lo reunido entre todas las personas. */
  saved_cents: number;
  /** Lo que ha apartado quien mira. Lo de cada una de las demás no lo da el servidor. */
  mine_cents: number;
}

async function run<T>(name: 'metas' | 'guardar_meta' | 'apuntar_en_meta' | 'archivar_meta', args: object): Promise<T> {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  const { data, error } = await supabase.rpc(name, args as never);
  if (error) throw error;
  return data as T;
}

export async function listGoals(groupId: string): Promise<Goal[]> {
  const rows = await run<Goal[] | null>('metas', { p_group: groupId });
  return (rows ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    target_cents: Number(g.target_cents),
    saved_cents: Number(g.saved_cents),
    mine_cents: Number(g.mine_cents),
  }));
}
export const saveGoal = (groupId: string, name: string, cents: number, id: string | null, key: string) =>
  run<string>('guardar_meta', {
    p_group: groupId,
    p_name: name,
    p_amount_cents: cents,
    p_id: id ?? undefined,
    p_client_key: key,
  });
/** Negativo quita, y nunca más de lo que puso quien lo pide. No mueve dinero. */
export const putAside = (goalId: string, cents: number, key: string) =>
  run<string>('apuntar_en_meta', { p_id: goalId, p_amount_cents: cents, p_client_key: key });
export const archiveGoal = (goalId: string) => run<null>('archivar_meta', { p_id: goalId });
