/**
 * «Descargar mis datos» (RGPD, artículos 15 y 20): un JSON con lo que la base guarda de ti,
 * legible y reutilizable en otra app. Gratis, desde Perfil, en segundos.
 *
 * Solo se incluye lo que la base asocia a tu cuenta o a tus altas como miembro. Los gastos de
 * otras personas en los que no participas no son datos tuyos y no se exportan; las cuentas
 * completas de un grupo se descargan aparte desde Saldos (CSV o PDF).
 */
import { supabase } from '@/lib/supabase';

export const MY_DATA_VERSION = 1;

type Row = Record<string, unknown>;

export interface MyDataInput {
  userId: string;
  email: string | null;
  profile: Row | null;
  consents: Row[];
  memberships: Row[];
  expenses: Row[];
  payers: Row[];
  shares: Row[];
  approvals: Row[];
  messages: Row[];
  settlements: Row[];
  notificationPrefs: Row[];
}

/** Arma el documento final. Pura, para poder probarla sin red. */
export function buildMyData(i: MyDataInput, now = new Date()) {
  const memberIds = new Set(i.memberships.map((m) => m.id as string));
  return {
    format: 'easycounts.mis-datos',
    version: MY_DATA_VERSION,
    generated_at: now.toISOString(),
    account: { id: i.userId, email: i.email },
    profile: i.profile,
    consents: i.consents,
    groups: i.memberships,
    expenses: i.expenses,
    // Lo que pagaste y lo que te tocaba en cada gasto, solo tus filas.
    my_payments_in_expenses: i.payers.filter((p) => memberIds.has(p.member_id as string)),
    my_shares_in_expenses: i.shares.filter((s) => memberIds.has(s.member_id as string)),
    my_decisions: i.approvals.filter((a) => memberIds.has(a.member_id as string)),
    my_messages: i.messages.filter((m) => memberIds.has(m.member_id as string)),
    settlements: i.settlements.filter(
      (s) => memberIds.has(s.from_member as string) || memberIds.has(s.to_member as string),
    ),
    notification_preferences: i.notificationPrefs,
    kept_only_on_this_device: [
      'Reglas para compartir desde el banco',
      'Datos de cobro (Bizum o IBAN) para liquidar',
      'Memoria de categorías sugeridas',
      'Gastos pendientes de enviar sin conexión',
    ],
  };
}

async function rows<T>(p: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await p;
  if (error) throw error;
  return data ?? [];
}

/** Lee tus datos con tu propia sesión: las reglas de la base solo dejan ver lo tuyo y lo de tus grupos. */
export async function fetchMyData(userId: string, email: string | null) {
  const db = supabase!;
  const memberships = await rows(
    db
      .from('group_members')
      .select('*, group:groups!group_members_group_id_fkey(id, name, kind, currency, created_at)')
      .eq('user_id', userId),
  );
  const memberIds = memberships.map((m) => m.id);
  const none = ['00000000-0000-0000-0000-000000000000'];
  const ids = memberIds.length ? memberIds : none;
  const [profile, consents, payers, shares, approvals, messages, settlementsFrom, settlementsTo, prefs] =
    await Promise.all([
      db.from('profiles').select('*').eq('id', userId).maybeSingle(),
      rows(db.from('consent_events').select('*').eq('user_id', userId)),
      rows(db.from('expense_payers').select('*').in('member_id', ids)),
      rows(db.from('expense_shares').select('*').in('member_id', ids)),
      rows(db.from('expense_approvals').select('*').in('member_id', ids)),
      rows(db.from('expense_messages').select('*').in('member_id', ids)),
      rows(db.from('settlements').select('*').in('from_member', ids)),
      rows(db.from('settlements').select('*').in('to_member', ids)),
      rows(db.from('notification_prefs').select('*').eq('user_id', userId)),
    ]);
  if (profile.error) throw profile.error;
  const expenseIds = [...new Set([...payers, ...shares].map((r) => r.expense_id as string))];
  const expenses = expenseIds.length
    ? await rows(
        db
          .from('expenses')
          .select(
            'id, group_id, description, amount_cents, currency, category, spent_at, status, note, created_at, deleted_at, orig_amount_cents, orig_currency, fx_rate, fx_date, fx_source',
          )
          .in('id', expenseIds),
      )
    : [];
  const created = await rows(
    db
      .from('expenses')
      .select(
        'id, group_id, description, amount_cents, currency, category, spent_at, status, note, created_at, deleted_at',
      )
      .eq('created_by', userId),
  );
  const byId = new Map<string, Row>();
  for (const e of [...expenses, ...created] as Row[]) byId.set(e.id as string, e);
  const settlements = new Map<string, Row>();
  for (const s of [...settlementsFrom, ...settlementsTo] as Row[]) settlements.set(s.id as string, s);
  return buildMyData({
    userId,
    email,
    profile: (profile.data as Row | null) ?? null,
    consents: consents as Row[],
    memberships: memberships as Row[],
    expenses: [...byId.values()],
    payers: payers as Row[],
    shares: shares as Row[],
    approvals: approvals as Row[],
    messages: messages as Row[],
    settlements: [...settlements.values()],
    notificationPrefs: prefs as Row[],
  });
}

export function myDataFileName(now = new Date()) {
  return `easycounts-mis-datos-${now.toISOString().slice(0, 10)}.json`;
}
