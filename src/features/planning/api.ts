import { supabase } from '@/lib/supabase';
import { GroupError } from '@/features/groups/api';
import { t } from '@/i18n';

import type { Budget, Child, MonthClosing, SplitPresetRow } from './types';

function db() {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  return supabase;
}

async function run<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export async function listChildren(groupId: string): Promise<Child[]> {
  const rows = await run(
    db()
      .from('group_children')
      .select('id, group_id, name, archived_at')
      .eq('group_id', groupId)
      .order('created_at', { ascending: true }),
  );
  return (rows ?? []) as Child[];
}

export const saveChild = (groupId: string, name: string, childId?: string | null) =>
  run(db().rpc('guardar_hijo', { p_group: groupId, p_name: name, p_child: childId ?? undefined }));

export const archiveChild = (childId: string) => run(db().rpc('archivar_hijo', { p_child: childId }));

export const assignChild = (expenseId: string, childId: string | null) =>
  run(db().rpc('asignar_hijo', { p_expense: expenseId, p_child: childId }));

export async function listPresetRows(groupId: string): Promise<SplitPresetRow[]> {
  const rows = await run(
    db().from('split_presets').select('group_id, category, child_id, member_id, basis_points').eq('group_id', groupId),
  );
  return ((rows ?? []) as SplitPresetRow[]).map((r) => ({ ...r, basis_points: Number(r.basis_points) }));
}

/** values = { member_id: puntos básicos }; {} quita el reparto pactado de esa combinación. */
export const savePreset = (
  groupId: string,
  category: string | null,
  childId: string | null,
  values: Record<string, number>,
) =>
  run(
    db().rpc('fijar_reparto_pactado', {
      p_group: groupId,
      p_category: category,
      p_child: childId,
      p_values: values,
    }),
  );

export async function listBudgets(groupId: string): Promise<Budget[]> {
  const rows = await run(
    db().from('group_budgets').select('id, group_id, category, amount_cents').eq('group_id', groupId),
  );
  return ((rows ?? []) as Budget[]).map((b) => ({ ...b, amount_cents: Number(b.amount_cents) }));
}

/** amountCents null quita el presupuesto. */
export const saveBudget = (groupId: string, category: string | null, amountCents: number | null) =>
  run(db().rpc('fijar_presupuesto', { p_group: groupId, p_category: category, p_amount_cents: amountCents }));

export async function listClosings(groupId: string): Promise<MonthClosing[]> {
  const rows = await run(
    db()
      .from('month_closings')
      .select('id, group_id, month, closed_at, closed_by, snapshot, hash')
      .eq('group_id', groupId)
      .order('month', { ascending: false }),
  );
  return (rows ?? []) as unknown as MonthClosing[];
}

export const closeMonth = (groupId: string, month: string) =>
  run(db().rpc('cerrar_mes', { p_group: groupId, p_month: month }));

export const verifyClosing = (closingId: string) => run(db().rpc('verificar_cierre', { p_closing: closingId }));
