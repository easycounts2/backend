import { GroupError } from '@/features/groups/api';
import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';

import type { LedgerCheck, LegalContent, LegalReport, MediatorGrant } from './types';

function db() {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  return supabase;
}

async function run<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export async function listReports(groupId: string): Promise<LegalReport[]> {
  const rows = await run(
    db()
      .from('legal_reports')
      .select('id, group_id, period_from, period_to, created_at, content, hash')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(20),
  );
  return (rows ?? []) as unknown as LegalReport[];
}

export const generateReport = (groupId: string, from: string, to: string) =>
  run(db().rpc('generar_informe', { p_group: groupId, p_from: from, p_to: to })) as Promise<string>;

export const verifyReport = (id: string) => run(db().rpc('verificar_informe', { p_report: id }));

/** El texto exacto cuya huella es la del informe. */
export async function reportFile(id: string): Promise<string> {
  const text = await run(db().rpc('descargar_informe', { p_report: id }));
  if (!text) throw new GroupError(t.legalReport.reports.missing);
  return text;
}

export const checkLedger = async (groupId: string) =>
  (await run(db().rpc('comprobar_registro', { p_group: groupId }))) as unknown as LedgerCheck;

export async function listGrants(groupId: string): Promise<MediatorGrant[]> {
  const rows = await run(
    db()
      .from('mediator_grants')
      .select(
        'id, group_id, label, days, created_at, activated_at, expires_at, revoked_at, approvals:mediator_approvals(member_id), accesses:mediator_access_log(count)',
      )
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(10),
  );
  return (rows ?? []) as unknown as MediatorGrant[];
}

export async function proposeMediator(groupId: string, label: string, days: number) {
  const rows = await run(db().rpc('proponer_mediador', { p_group: groupId, p_label: label, p_days: days }));
  const row = (rows as { grant_id: string; token: string }[] | null)?.[0];
  if (!row) throw new GroupError(t.legalReport.mediator.error);
  return row;
}

export const approveMediator = (id: string) => run(db().rpc('aprobar_mediador', { p_grant: id }));
export const revokeMediator = (id: string) => run(db().rpc('revocar_mediador', { p_grant: id }));

/** Vista del mediador con su enlace (sin cuenta). */
export const viewAsMediator = async (token: string) =>
  (await run(db().rpc('ver_como_mediador', { p_token: token }))) as unknown as LegalContent;
