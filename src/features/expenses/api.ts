/**
 * Gastos, saldos y pagos en Supabase. Todo se escribe con funciones del servidor que
 * comprueban permisos y que los importes cuadran al céntimo (ver migración fase3_gastos).
 */
import { GroupError, groupErrorMessage } from '@/features/groups/api';
import { t } from '@/i18n/es';
import type { Json } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

import type { BalanceRow, Expense, ExpensePart, Preapproval, Settlement, SettlementMethod, SplitKind } from './types';

export { groupErrorMessage as expenseErrorMessage };

function db() {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  return supabase;
}

async function run<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

const EXPENSE_COLUMNS =
  'id, group_id, description, category, amount_cents, currency, split, status, is_extraordinary, spent_at, note, version, created_by, created_at, preapproval_id, payers:expense_payers(member_id, amount_cents), shares:expense_shares(member_id, amount_cents, weight), approvals:expense_approvals(member_id, decision, reason, decided_at)';

export async function listExpenses(groupId: string, limit = 200): Promise<Expense[]> {
  const rows = await run(
    db()
      .from('expenses')
      .select(EXPENSE_COLUMNS)
      .eq('group_id', groupId)
      .is('deleted_at', null)
      .order('spent_at', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit),
  );
  return (rows ?? []) as unknown as Expense[];
}

export async function getExpense(id: string): Promise<Expense | null> {
  const row = await run(
    db().from('expenses').select(EXPENSE_COLUMNS).eq('id', id).is('deleted_at', null).maybeSingle(),
  );
  return (row as unknown as Expense | null) ?? null;
}

export interface SaveExpenseInput {
  groupId: string;
  expenseId?: string | null;
  description: string;
  amountCents: number;
  payers: ExpensePart[];
  shares: ExpensePart[];
  split: SplitKind;
  category: string | null;
  spentAt: string;
  note: string | null;
  isExtraordinary: boolean;
  preapprovalId: string | null;
}

export const saveExpense = (i: SaveExpenseInput) =>
  run(
    db().rpc('guardar_gasto', {
      p_group: i.groupId,
      p_description: i.description,
      p_amount_cents: i.amountCents,
      p_payers: i.payers as unknown as Json,
      p_shares: i.shares as unknown as Json,
      p_split: i.split,
      p_category: i.category ?? undefined,
      p_spent_at: i.spentAt,
      p_note: i.note ?? undefined,
      p_is_extraordinary: i.isExtraordinary,
      p_preapproval: i.preapprovalId ?? undefined,
      p_expense: i.expenseId ?? undefined,
    }),
  ) as Promise<string>;

export const decideExpense = (id: string, accept: boolean, reason?: string) =>
  run(db().rpc('decidir_gasto', { p_expense: id, p_accept: accept, p_reason: reason })) as Promise<string>;

export const deleteExpense = (id: string, reason?: string) =>
  run(db().rpc('borrar_gasto', { p_expense: id, p_reason: reason }));

export async function getBalances(groupId: string): Promise<BalanceRow[]> {
  const rows = await run(db().rpc('saldos_grupo', { p_group: groupId }));
  return ((rows ?? []) as BalanceRow[]).map((r) => ({
    member_id: r.member_id,
    paid_cents: Number(r.paid_cents),
    owed_cents: Number(r.owed_cents),
    settled_cents: Number(r.settled_cents),
    net_cents: Number(r.net_cents),
  }));
}

export async function listSettlements(groupId: string): Promise<Settlement[]> {
  const rows = await run(
    db()
      .from('settlements')
      .select(
        'id, group_id, from_member, to_member, amount_cents, method, settled_on, note, created_by, created_at, voided_at, void_reason',
      )
      .eq('group_id', groupId)
      .order('settled_on', { ascending: false })
      .order('created_at', { ascending: false }),
  );
  return (rows ?? []) as unknown as Settlement[];
}

export const registerSettlement = (i: {
  groupId: string;
  from: string;
  to: string;
  amountCents: number;
  method: SettlementMethod;
  settledOn: string;
  note: string | null;
}) =>
  run(
    db().rpc('registrar_liquidacion', {
      p_group: i.groupId,
      p_from: i.from,
      p_to: i.to,
      p_amount_cents: i.amountCents,
      p_method: i.method,
      p_settled_on: i.settledOn,
      p_note: i.note ?? undefined,
    }),
  ) as Promise<string>;

export const voidSettlement = (id: string, reason?: string) =>
  run(db().rpc('anular_liquidacion', { p_settlement: id, p_reason: reason }));

export async function listPreapprovals(groupId: string): Promise<Preapproval[]> {
  const rows = await run(
    db().from('expense_preapprovals').select('*').eq('group_id', groupId).order('created_at', { ascending: false }),
  );
  return (rows ?? []) as unknown as Preapproval[];
}

export const requestPreapproval = (i: {
  groupId: string;
  description: string;
  maxAmountCents: number;
  category: string | null;
  note: string | null;
}) =>
  run(
    db().rpc('pedir_preaprobacion', {
      p_group: i.groupId,
      p_description: i.description,
      p_max_amount_cents: i.maxAmountCents,
      p_category: i.category ?? undefined,
      p_note: i.note ?? undefined,
    }),
  ) as Promise<string>;

/** accept = null cancela la petición propia. */
export const decidePreapproval = (id: string, accept: boolean | null, reason?: string) =>
  run(db().rpc('decidir_preaprobacion', { p_preapproval: id, p_accept: accept, p_reason: reason }));

export const setAgreedPercents = (groupId: string, values: Record<string, number>) =>
  run(db().rpc('fijar_porcentajes', { p_group: groupId, p_values: values }));

export const setAutoAccept = (groupId: string, value: boolean) =>
  run(db().from('groups').update({ auto_accept: value }).eq('id', groupId));
