/**
 * «Descargar mis datos» (RGPD, artículos 15 y 20): un JSON con lo que la base guarda de ti,
 * legible y reutilizable en otra app. Gratis, desde Perfil. Los archivos que lo acompañan, en myDataFiles.ts.
 *
 * Solo se incluye lo que la base asocia a tu cuenta o a tus altas como miembro. Los gastos de
 * otras personas en los que no participas no son datos tuyos y no se exportan; las cuentas
 * completas de un grupo se descargan aparte desde Saldos (CSV o PDF).
 */
import { supabase } from '@/lib/supabase';

import { type MyFiles, receiptFile } from './myDataFiles';

export const MY_DATA_VERSION = 6;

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
  recurring: Row[];
  preapprovals: Row[];
  joinRequests: Row[];
  children: Row[];
  reports: Row[];
  agreements: Row[];
  /** Por grupo: quién entró, salió, administró o cambió reglas, con la huella de cada paso. Sin nombres. */
  permissions: Row[];
  referralCodes: Row[];
  bankWaitlist: Row[];
  /** Los recibos que subiste, también los cambiados y los de grupos que has dejado. */
  receipts: Row[];
  /** Las denuncias que enviaste y qué se respondió. */
  denuncias: Row[];
  /** Lo que has apartado en las metas de tus grupos, también en los que has dejado. */
  goals: Row[];
  /** Tus finanzas personales: apuntes, fijos, límites y metas. */
  personal: Row;
  /** Móviles con avisos, y tu parte de los grupos que has dejado. */
  others: { devices: Row[]; groups_i_left: Row[] };
}

export type MyData = ReturnType<typeof buildMyData>;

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
    recurring_expenses: i.recurring.filter(
      (r) =>
        r.created_by === i.userId ||
        memberIds.has(r.payer_member as string) ||
        (r.members as string[]).some((m) => memberIds.has(m)),
    ),
    my_preapprovals: i.preapprovals.filter(
      (p) => memberIds.has(p.requested_by_member as string) || memberIds.has(p.decided_by_member as string),
    ),
    // Quien administra ve también las de otras personas: esas no son datos suyos.
    my_join_requests: i.joinRequests.filter((r) => r.user_id === i.userId),
    // Solo de los grupos en los que participas; quien observa (un abogado, por ejemplo) no se los lleva.
    children: i.children.filter((c) =>
      i.memberships.some((m) => m.group_id === c.group_id && !m.left_at && m.role !== 'observer'),
    ),
    reports_i_created: i.reports.filter((r) => r.created_by === i.userId).map((r) => ({ ...r, content: undefined })),
    permission_history: i.permissions,
    my_agreements: i.agreements.filter((a) => memberIds.has(a.member_id as string)),
    my_referral_code: i.referralCodes,
    bank_waitlist: i.bankWaitlist,
    my_receipts: i.receipts.map((r) => ({ ...r, file: receiptFile(r.path as string) })),
    reports_i_sent: i.denuncias,
    my_goal_savings: i.goals,
    my_personal_finances: i.personal,
    devices_with_notices: i.others.devices,
    groups_i_left: i.others.groups_i_left,
    kept_only_on_this_device: [
      'Reglas para compartir desde el banco',
      'Datos de cobro (Bizum o IBAN) para liquidar',
      'Memoria de categorías sugeridas',
      'Gastos pendientes de enviar sin conexión',
    ],
    not_in_this_file: [
      'Los recibos que subieron otras personas: se abren desde cada gasto',
      'El texto de los informes de grupos que ya has dejado: escríbenos y te lo enviamos',
    ],
  };
}

type Page = { data: unknown[] | null; error: unknown };
const PAGE = 500;
/** Ids por petición: van en la dirección, y con cientos el servidor la rechaza por larga. */
const BATCH = 80;

/** Todas las filas, página a página: la API corta en un tope sin avisar. La consulta necesita un orden sin empates. */
export async function allRows(page: (from: number, to: number) => PromiseLike<Page>): Promise<Row[]> {
  const out: Row[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as Row[]));
    if ((data?.length ?? 0) < PAGE) return out;
  }
}

const unique = (list: Row[]) => [...new Map(list.map((r) => [r.id as string, r])).values()];

const EXPENSE =
  'id, group_id, description, amount_cents, currency, category, spent_at, status, note, is_extraordinary, receipt_path, created_at, deleted_at, orig_amount_cents, orig_currency, fx_rate, fx_date, fx_source';

/** Lee tus datos con tu propia sesión: las reglas de la base solo dejan ver lo tuyo y lo de tus grupos. */
export async function fetchMyData(userId: string, email: string | null): Promise<{ data: MyData; files: MyFiles }> {
  const db = supabase!;
  const memberships = await allRows((a, b) =>
    db
      .from('group_members')
      .select('*, group:groups!group_members_group_id_fkey(id, name, kind, currency, created_at)')
      .eq('user_id', userId)
      .order('id')
      .range(a, b),
  );
  const ids = memberships.length ? memberships.map((m) => m.id as string) : ['00000000-0000-0000-0000-000000000000'];
  const [
    profile,
    consents,
    payers,
    shares,
    approvals,
    messages,
    paid,
    received,
    prefs,
    created,
    recurring,
    preapprovals,
    joinRequests,
    children,
    reports,
    agreements,
    referralCodes,
    bankWaitlist,
    receipts,
    denuncias,
    goals,
    elsewhere,
    personal,
  ] = await Promise.all([
    db.from('profiles').select('*').eq('id', userId).maybeSingle(),
    allRows((a, b) => db.from('consent_events').select('*').eq('user_id', userId).order('id').range(a, b)),
    allRows((a, b) =>
      db.from('expense_payers').select('*').in('member_id', ids).order('expense_id').order('member_id').range(a, b),
    ),
    allRows((a, b) =>
      db.from('expense_shares').select('*').in('member_id', ids).order('expense_id').order('member_id').range(a, b),
    ),
    allRows((a, b) =>
      db.from('expense_approvals').select('*').in('member_id', ids).order('expense_id').order('member_id').range(a, b),
    ),
    allRows((a, b) => db.from('expense_messages').select('*').in('member_id', ids).order('id').range(a, b)),
    allRows((a, b) => db.from('settlements').select('*').in('from_member', ids).order('id').range(a, b)),
    allRows((a, b) => db.from('settlements').select('*').in('to_member', ids).order('id').range(a, b)),
    allRows((a, b) => db.from('notification_prefs').select('*').eq('user_id', userId).order('member_id').range(a, b)),
    allRows((a, b) => db.from('expenses').select(EXPENSE).eq('created_by', userId).order('id').range(a, b)),
    allRows((a, b) => db.from('recurring_expenses').select('*').order('id').range(a, b)),
    allRows((a, b) => db.from('expense_preapprovals').select('*').order('id').range(a, b)),
    allRows((a, b) =>
      db
        .from('group_join_requests')
        .select('id, group_id, user_id, display_name, status, created_at, decided_at')
        .eq('user_id', userId)
        .order('id')
        .range(a, b),
    ),
    allRows((a, b) => db.from('group_children').select('*').order('id').range(a, b)),
    allRows((a, b) =>
      db
        .from('legal_reports')
        .select('id, group_id, period_from, period_to, created_by, created_at, hash, content')
        .eq('created_by', userId)
        .order('id')
        .range(a, b),
    ),
    allRows((a, b) =>
      db
        .from('group_agreements')
        .select('*')
        .in('member_id', ids)
        .order('group_id')
        .order('member_id')
        .order('kind')
        .range(a, b),
    ),
    allRows((a, b) => db.from('referral_codes').select('*').eq('user_id', userId).order('user_id').range(a, b)),
    allRows((a, b) => db.from('bank_waitlist').select('*').eq('user_id', userId).order('user_id').range(a, b)),
    allRows((a, b) => db.rpc('mis_recibos').range(a, b)),
    allRows((a, b) => db.rpc('mis_denuncias').range(a, b)),
    allRows((a, b) => db.rpc('mis_metas').range(a, b)),
    db.rpc('mis_otros_datos'),
    db.rpc('mis_finanzas'),
  ]);
  if (profile.error) throw profile.error;
  if (elsewhere.error) throw elsewhere.error;
  if (personal.error) throw personal.error;
  const permissions: Row[] = [];
  for (const m of memberships.filter((x) => !x.left_at)) {
    const { data, error } = await db.rpc('historial_permisos', { p_group: m.group_id as string });
    if (error) throw error;
    permissions.push({ group_id: m.group_id, ...(data as Row) });
  }
  const known = new Set(created.map((e) => e.id as string));
  const missing = [...new Set([...payers, ...shares].map((r) => r.expense_id as string))].filter((e) => !known.has(e));
  const others: Row[] = [];
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    others.push(
      ...(await allRows((a, b) => db.from('expenses').select(EXPENSE).in('id', batch).order('id').range(a, b))),
    );
  }
  const data = buildMyData({
    userId,
    email,
    profile: (profile.data as Row | null) ?? null,
    consents,
    memberships,
    expenses: [...created, ...others],
    payers,
    shares,
    approvals,
    messages,
    settlements: unique([...paid, ...received]),
    notificationPrefs: prefs,
    recurring,
    preapprovals,
    joinRequests,
    children,
    reports,
    agreements,
    permissions,
    referralCodes,
    bankWaitlist,
    receipts,
    denuncias,
    goals,
    personal: personal.data as Row,
    others: elsewhere.data as MyDataInput['others'],
  });
  return {
    data,
    files: {
      photo: ((profile.data as Row | null)?.avatar_url as string | null) ?? null,
      receipts: receipts as unknown as MyFiles['receipts'],
      reports: reports as unknown as MyFiles['reports'],
    },
  };
}
