import { useState } from 'react';

import { GroupError } from '@/features/groups/api';
import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { useFocusLoad } from '@/lib/useFocusLoad';

import type { Reason } from './rules';

export interface Channel {
  open: boolean;
  /** El correo que lee una persona. Lo pone quien abre el canal en el servidor: aquí no hay ninguno escrito. */
  email: string | null;
}
const CLOSED: Channel = { open: false, email: null };

export type Outcome = 'nada' | 'ocultar' | 'mostrar' | 'bloquear' | 'desbloquear';
export interface ReportAnswer {
  created_at: string;
  status: 'recibida' | 'resuelta';
  outcome: Outcome | null;
  answer: string | null;
  decided_at: string | null;
}

function db() {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  return supabase;
}

let known: Channel | null = null;

/** Se pregunta una vez por visita. Si no se puede saber, cerrado: no se ofrece un botón que no va a funcionar. */
export async function reportChannel(): Promise<Channel> {
  if (known) return known;
  if (!supabase) return CLOSED;
  const { data, error } = await supabase.rpc('canal_de_denuncias');
  if (error) return CLOSED;
  const c = data as { abierto?: boolean; correo?: string | null } | null;
  known = { open: Boolean(c?.abierto), email: c?.correo ?? null };
  return known;
}

/** null mientras se pregunta. */
export function useReportChannel(): Channel | null {
  const [channel, setChannel] = useState<Channel | null>(known);
  useFocusLoad(load);
  function load() {
    if (!channel) void reportChannel().then(setChannel, () => setChannel(CLOSED));
  }
  return channel;
}

export async function report(i: {
  reason: Reason;
  key: string;
  expenseId?: string;
  memberId?: string;
  text: string;
}): Promise<string> {
  const { data, error } = await db().rpc('denunciar', {
    p_reason: i.reason,
    p_client_key: i.key,
    p_expense: i.expenseId,
    p_member: i.memberId,
    p_description: i.text.trim() || undefined,
  });
  if (error) throw error;
  return data;
}

export async function reportWithoutAccount(i: {
  reason: Reason;
  key: string;
  where: string;
  text: string;
  email: string;
}): Promise<string> {
  const { data, error } = await db().rpc('denunciar_sin_cuenta', {
    p_reason: i.reason,
    p_client_key: i.key,
    p_label: i.where.trim(),
    p_description: i.text.trim(),
    p_note: i.email.trim() || undefined,
  });
  if (error) throw error;
  return data;
}

/** null: esa referencia no existe. */
export async function reportAnswer(reference: string): Promise<ReportAnswer | null> {
  const { data, error } = await db().rpc('consultar_denuncia', { p_code: reference });
  if (error) throw error;
  return data as unknown as ReportAnswer | null;
}
