/**
 * Preferencias de avisos por grupo y tipo (ver migración fase0_avisos). Son privadas: cada
 * persona solo ve y cambia las suyas. Silenciar no oculta nada dentro de la app.
 */
import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';

import { GroupError } from './api';

export type NoticeKind =
  'expense_to_decide' | 'expense_decided' | 'settlement' | 'recurring' | 'reminder' | 'month_ready';

export const NOTICE_KINDS: readonly NoticeKind[] = [
  'expense_to_decide',
  'expense_decided',
  'settlement',
  'recurring',
  'reminder',
  'month_ready',
];

export interface NoticePrefs {
  muted: boolean;
  mutedKinds: NoticeKind[];
}

export const DEFAULT_PREFS: NoticePrefs = { muted: false, mutedKinds: [] };

function db() {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  return supabase;
}

export async function getNoticePrefs(memberId: string): Promise<NoticePrefs> {
  const { data, error } = await db()
    .from('notification_prefs')
    .select('muted, muted_kinds')
    .eq('member_id', memberId)
    .maybeSingle();
  if (error) throw error;
  return data ? { muted: data.muted, mutedKinds: data.muted_kinds } : DEFAULT_PREFS;
}

export async function saveNoticePrefs(groupId: string, prefs: NoticePrefs): Promise<void> {
  const { error } = await db().rpc('guardar_avisos', {
    p_group: groupId,
    p_muted: prefs.muted,
    p_muted_kinds: prefs.mutedKinds,
  });
  if (error) throw error;
}

/** Activa o desactiva un tipo de aviso sin repetir ni perder los demás. */
export function toggleKind(prefs: NoticePrefs, kind: NoticeKind, on: boolean): NoticePrefs {
  const rest = prefs.mutedKinds.filter((k) => k !== kind);
  return { ...prefs, mutedKinds: on ? rest : [...rest, kind] };
}
