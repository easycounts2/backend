import { useCallback, useState } from 'react';

import { GroupError } from '@/features/groups/api';
import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { useFocusLoad } from '@/lib/useFocusLoad';

export async function getNoMessages(groupId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase
    .from('group_safety')
    .select('no_messages')
    .eq('group_id', groupId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.no_messages);
}

export async function setNoMessages(groupId: string, on: boolean): Promise<void> {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  const { error } = await supabase.rpc('cambiar_sin_mensajes', { p_group: groupId, p_on: on });
  if (error) throw error;
}

/**
 * ¿Este grupo funciona sin mensajes? Si no se puede saber (sin red), la pantalla se queda como siempre:
 * quien lo hace cumplir es el servidor, que rechaza el texto libre.
 */
export function useNoMessages(groupId: string | undefined) {
  const [on, setOn] = useState(false);
  const reload = useCallback(async () => {
    if (groupId) await getNoMessages(groupId).then(setOn, () => undefined);
  }, [groupId]);
  useFocusLoad(reload);
  return { on, reload };
}
