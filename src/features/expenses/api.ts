/**
 * Gastos, saldos y pagos en Supabase. Todo se escribe con funciones del servidor que
 * comprueban permisos y que los importes cuadran al céntimo (ver migración fase3_gastos).
 */
import { GroupError, groupErrorMessage } from '@/features/groups/api';
import { t } from '@/i18n';
import type { Json } from '@/lib/database.types';
import { isGuestSession } from '@/lib/guest';
import { readAll } from '@/lib/readAll';
import { HeicError, preparePhoto } from '@/lib/preparePhoto';
import { supabase } from '@/lib/supabase';

import type {
  ApprovalMode,
  ApprovalRule,
  BalanceRow,
  Expense,
  ExpensePart,
  Preapproval,
  Recurrence,
  RecurringExpense,
  Settlement,
  SettlementMethod,
  SplitKind,
} from './types';
import type { RulesAgreement } from './agreement';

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

// «*» en vez de la lista de columnas: así la app sigue funcionando antes y después de aplicar una
// migración que añade columnas (por ejemplo, las de otra divisa de la fase 4).
const EXPENSE_COLUMNS =
  '*, payers:expense_payers(member_id, amount_cents), shares:expense_shares(member_id, amount_cents, weight), approvals:expense_approvals(member_id, decision, reason, decided_at, by_silence), messages:expense_messages(id, member_id, kind, body, created_at)';

/** Todos los gastos del grupo. De esta lista salen el CSV, el PDF y las estadísticas: no puede faltar ninguno. */
export async function listExpenses(groupId: string): Promise<Expense[]> {
  const rows = await readAll((from, to) =>
    db()
      .from('expenses')
      .select(EXPENSE_COLUMNS, { count: 'exact' })
      .eq('group_id', groupId)
      .is('deleted_at', null)
      .order('spent_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
  return rows as unknown as Expense[];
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
  /** Clave del alta: la misma en cada reintento para que el servidor no duplique el gasto. */
  clientKey?: string | null;
  /** Pagado en otra divisa: importe original, divisa, tipo (divisa del grupo por 1 unidad), fecha y origen. */
  foreign?: { amountCents: number; currency: string; rate: number; date: string; source: 'ecb' | 'manual' } | null;
  /** Solo en un alta: se marca como recurrente en la misma operación, con su hijo si lo tiene. */
  repeat?: { frequency: Recurrence; childId: string | null } | null;
}

export const saveExpense = (i: SaveExpenseInput) => {
  if (i.repeat && !i.expenseId) return saveRepeating(i, i.repeat);
  return run(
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
      p_client_key: i.expenseId ? undefined : (i.clientKey ?? undefined),
      p_orig_amount_cents: i.foreign?.amountCents,
      p_orig_currency: i.foreign?.currency,
      p_fx_rate: i.foreign?.rate,
      p_fx_date: i.foreign?.date,
      p_fx_source: i.foreign?.source,
    }),
  ) as Promise<string>;
};

/** El gasto y su repetición, o ninguno de los dos. */
const saveRepeating = (i: SaveExpenseInput, repeat: NonNullable<SaveExpenseInput['repeat']>) =>
  run(
    db().rpc('guardar_gasto_recurrente', {
      p_group: i.groupId,
      p_description: i.description,
      p_amount_cents: i.amountCents,
      p_payers: i.payers as unknown as Json,
      p_shares: i.shares as unknown as Json,
      p_split: i.split,
      p_spent_at: i.spentAt,
      p_client_key: i.clientKey!,
      p_frequency: repeat.frequency,
      p_category: i.category ?? undefined,
      p_note: i.note ?? undefined,
      p_child: repeat.childId ?? undefined,
      p_orig_amount_cents: i.foreign?.amountCents,
      p_orig_currency: i.foreign?.currency,
      p_fx_rate: i.foreign?.rate,
      p_fx_date: i.foreign?.date,
      p_fx_source: i.foreign?.source,
    }),
  ) as Promise<string>;

/** Se envía la versión que la persona tiene delante: si el gasto cambió entre medias, el servidor no lo acepta. */
export async function decideExpense(
  seen: Pick<Expense, 'id' | 'version'>,
  accept: boolean,
  reason?: string,
): Promise<string> {
  const fn = (await isGuestSession()) ? 'decidir_gasto_invitado' : 'decidir_gasto';
  return run(
    db().rpc(fn, { p_expense: seen.id, p_accept: accept, p_reason: reason, p_version: seen.version }),
  ) as Promise<string>;
}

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
  const rows = await readAll((from, to) =>
    db()
      .from('settlements')
      .select(
        'id, group_id, from_member, to_member, amount_cents, method, settled_on, note, created_by, created_at, voided_at, void_reason, confirmed_at, confirmed_by',
        { count: 'exact' },
      )
      .eq('group_id', groupId)
      .order('settled_on', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
  return rows as unknown as Settlement[];
}

export const registerSettlement = (i: {
  groupId: string;
  from: string;
  to: string;
  amountCents: number;
  method: SettlementMethod;
  settledOn: string;
  note: string | null;
  /** La misma en cada reintento: el servidor devuelve el pago ya apuntado en vez de apuntarlo dos veces. */
  clientKey: string;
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
      p_client_key: i.clientKey,
    }),
  ) as Promise<string>;

export const confirmSettlement = (id: string) => run(db().rpc('confirmar_liquidacion', { p_settlement: id }));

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

export interface InboxItem {
  kind: 'expense' | 'preapproval' | 'payment';
  /** Solo en pagos: el miembro que dice haber pagado. */
  fromMember?: string;
  id: string;
  groupId: string;
  groupName: string;
  description: string;
  amountCents: number;
  currency: string;
  date: string;
  category: string | null;
}

interface IncomingPayment {
  id: string;
  group_id: string;
  from_member: string;
  to_member: string;
  amount_cents: number;
  settled_on: string;
  confirmed_at: string | null;
  voided_at: string | null;
}

/**
 * Pagos que alguien dice haberte hecho y aún no has confirmado. Sin esto, quien cobra
 * no se entera de que tiene que decir «Lo he recibido» (solo lo veía en Saldos).
 */
export function paymentsToConfirm(
  rows: IncomingPayment[],
  groups: Map<string, { name: string; currency: string; myMemberId: string | null }>,
): InboxItem[] {
  return rows.flatMap((r) => {
    const g = groups.get(r.group_id);
    if (!g || r.confirmed_at || r.voided_at || r.to_member !== g.myMemberId) return [];
    return [
      {
        kind: 'payment' as const,
        id: r.id,
        fromMember: r.from_member,
        groupId: r.group_id,
        groupName: g.name,
        description: '',
        amountCents: r.amount_cents,
        currency: g.currency,
        date: r.settled_on,
        category: null,
      },
    ];
  });
}

/** Lo que te toca decidir en todos tus grupos: gastos por aceptar, preaprobaciones de otras personas y pagos que te han hecho por confirmar. */
export async function listInbox(groups: { id: string; name: string; currency: string; myMemberId: string | null }[]) {
  const mine = groups.filter((g) => g.myMemberId);
  if (!supabase || mine.length === 0) return { toDecide: [] as InboxItem[], recent: [] as Expense[] };
  const byGroup = new Map(mine.map((g) => [g.id, g]));
  const memberIds = mine.map((g) => g.myMemberId!);
  const groupIds = mine.map((g) => g.id);

  const [approvals, pre, recent, incoming] = await Promise.all([
    run(
      db()
        .from('expense_approvals')
        .select(
          'expense_id, group_id, expense:expenses(id, description, amount_cents, currency, spent_at, category, deleted_at)',
        )
        .is('decision', null)
        .in('member_id', memberIds),
    ),
    run(
      db()
        .from('expense_preapprovals')
        .select('id, group_id, description, max_amount_cents, created_at, category, requested_by_member')
        .eq('status', 'pending')
        .in('group_id', groupIds),
    ),
    run(
      db()
        .from('expenses')
        .select(EXPENSE_COLUMNS)
        .in('group_id', groupIds)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(20),
    ),
    run(
      db()
        .from('settlements')
        .select('id, group_id, from_member, to_member, amount_cents, settled_on, confirmed_at, voided_at')
        .in('to_member', memberIds)
        .is('confirmed_at', null)
        .is('voided_at', null),
    ),
  ]);

  const toDecide: InboxItem[] = [];
  for (const a of (approvals ?? []) as unknown as {
    group_id: string;
    expense: {
      id: string;
      description: string;
      amount_cents: number;
      currency: string;
      spent_at: string;
      category: string | null;
      deleted_at: string | null;
    } | null;
  }[]) {
    if (!a.expense || a.expense.deleted_at) continue;
    toDecide.push({
      kind: 'expense',
      id: a.expense.id,
      groupId: a.group_id,
      groupName: byGroup.get(a.group_id)?.name ?? '',
      description: a.expense.description,
      amountCents: a.expense.amount_cents,
      currency: a.expense.currency,
      date: a.expense.spent_at,
      category: a.expense.category,
    });
  }
  for (const p of pre ?? []) {
    const g = byGroup.get(p.group_id);
    if (!g || p.requested_by_member === g.myMemberId) continue;
    toDecide.push({
      kind: 'preapproval',
      id: p.id,
      groupId: p.group_id,
      groupName: g.name,
      description: p.description,
      amountCents: p.max_amount_cents,
      currency: g.currency,
      date: p.created_at.slice(0, 10),
      category: p.category,
    });
  }
  toDecide.push(...paymentsToConfirm(incoming ?? [], byGroup));
  toDecide.sort((a, b) => b.date.localeCompare(a.date));
  return { toDecide, recent: (recent ?? []) as unknown as Expense[] };
}

// ---------- Recibos ----------

const RECEIPTS = 'receipts';
const RECEIPT_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'application/pdf': 'pdf',
};
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;

/** Ruta del recibo dentro del bucket: <grupo>/<gasto>/<nombre>. Las políticas de Storage dependen de ella. */
export function receiptPath(groupId: string, expenseId: string, name: string, mime: string) {
  const ext = RECEIPT_TYPES[mime];
  if (!ext) throw new GroupError(t.expenses.receipt.badType);
  return `${groupId}/${expenseId}/${name}.${ext}`;
}

/** Sube la foto o el PDF y lo deja adjunto al gasto. */
export async function uploadReceipt(i: {
  groupId: string;
  expenseId: string;
  name: string;
  body: ArrayBuffer;
  mime: string;
}) {
  const { body, mime } = await preparePhoto(i.body, i.mime).catch((e) => {
    throw new GroupError(e instanceof HeicError ? t.expenses.receipt.heic : t.expenses.receipt.broken);
  });
  if (body.byteLength > RECEIPT_MAX_BYTES) throw new GroupError(t.expenses.receipt.tooBig);
  const path = receiptPath(i.groupId, i.expenseId, i.name, mime);
  // Sin copia en el navegador: por defecto Supabase la deja una hora, más que los 10 minutos que vale el enlace.
  const { error } = await db()
    .storage.from(RECEIPTS)
    .upload(path, body, { contentType: mime, upsert: false, cacheControl: '0' });
  if (error) throw error;
  await run(db().rpc('adjuntar_recibo', { p_expense: i.expenseId, p_path: path }));
  return path;
}

/** Quita el recibo antes de que otra persona haya decidido, y borra el archivo. Después ya es parte de lo aceptado. */
export async function removeReceipt(expenseId: string) {
  const path = (await run(db().rpc('quitar_recibo', { p_expense: expenseId }))) as string;
  // El gasto ya no lo enseña. Si el archivo no se borra, queda privado y sin enlace.
  await db().storage.from(RECEIPTS).remove([path]);
}

export interface MyReceipt {
  path: string;
  expense_id: string;
  current: boolean;
  uploaded_at: string;
}

/** Los recibos que subí yo a un gasto (o todos): el que se ve ahora y los que cambié después. */
export async function myReceipts(expenseId?: string) {
  return (await run(db().rpc('mis_recibos', expenseId ? { p_expense: expenseId } : {}))) as unknown as MyReceipt[];
}

/** Borra un recibo mío, aunque el gasto ya esté aceptado. El gasto no cambia y queda escrito quién lo borró. */
export async function eraseReceipt(expenseId: string, path: string) {
  await run(db().rpc('borrar_recibo', { p_expense: expenseId, p_path: path }));
  // Si el archivo no se borra ahora, la tarea diaria lo encarga: el gasto ya no lo enseña.
  await db().storage.from(RECEIPTS).remove([path]);
}

/** Todos los míos, de una vez: antes de borrar la cuenta, que es cuando todavía se puede. */
export async function eraseMyReceipts() {
  const paths = (await run(db().rpc('borrar_mis_recibos'))) as string[];
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await db()
      .storage.from(RECEIPTS)
      .remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
}

/** Enlace temporal (10 minutos) para ver un recibo. Solo funciona para miembros del grupo. */
export async function receiptUrl(path: string): Promise<string> {
  const { data, error } = await db().storage.from(RECEIPTS).createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}

// ---------- Gastos recurrentes ----------

export async function listRecurring(groupId: string): Promise<RecurringExpense[]> {
  const rows = await run(
    db()
      .from('recurring_expenses')
      // «*» por lo mismo que en los gastos: vale antes y después de una migración que añade columnas.
      .select('*')
      .eq('group_id', groupId)
      .is('deleted_at', null)
      .order('next_on', { ascending: true }),
  );
  return (rows ?? []) as unknown as RecurringExpense[];
}

export interface SaveRecurringInput {
  groupId: string;
  id?: string | null;
  description: string;
  amountCents: number;
  payerMember: string;
  members: string[];
  split: SplitKind;
  /** En el orden de `members`. Null solo a partes iguales. */
  weights: number[] | null;
  frequency: Recurrence;
  startOn: string;
  category: string | null;
  clientKey?: string | null;
}

export const saveRecurring = (i: SaveRecurringInput) =>
  run(
    db().rpc('guardar_recurrente', {
      p_group: i.groupId,
      p_description: i.description,
      p_amount_cents: i.amountCents,
      p_payer: i.payerMember,
      p_members: i.members,
      p_weights: i.weights ?? undefined,
      p_split: i.split,
      p_frequency: i.frequency,
      p_start_on: i.startOn,
      p_category: i.category ?? undefined,
      p_id: i.id ?? undefined,
      p_client_key: i.id ? undefined : (i.clientKey ?? undefined),
    }),
  );

/** Marca un gasto ya apuntado. Va la versión que se está viendo: si cambió entre medias, el servidor no lo repite. */
export const makeRecurring = (seen: Pick<Expense, 'id' | 'version'>, frequency: Recurrence, clientKey: string) =>
  run(
    db().rpc('hacer_recurrente', {
      p_expense: seen.id,
      p_frequency: frequency,
      p_client_key: clientKey,
      p_version: seen.version,
    }),
  );

export const pauseRecurring = (id: string, active: boolean) =>
  run(db().rpc('pausar_recurrente', { p_id: id, p_active: active }));

export const deleteRecurring = (id: string) => run(db().rpc('borrar_recurrente', { p_id: id }));

/**
 * Apunta los gastos recurrentes que tocan hasta hoy. Es idempotente en el servidor.
 * Si falla (sin conexión, o la función aún no existe) no bloquea la pantalla: se reintenta al volver.
 */
export async function generateRecurring(groupId: string): Promise<number> {
  // Un invitado sin cuenta no apunta nada: lo hará quien sí puede al abrir el grupo.
  if (!supabase || (await isGuestSession())) return 0;
  const { data, error } = await supabase.rpc('generar_recurrentes', { p_group: groupId });
  return error ? 0 : (data ?? 0);
}

// ---------- Reglas de aprobación (fase 2) ----------

export async function listRules(groupId: string): Promise<ApprovalRule[]> {
  const rows = await run(
    db().from('approval_rules').select('*').eq('group_id', groupId).order('created_at', { ascending: true }),
  );
  return ((rows ?? []) as ApprovalRule[]).map((r) => ({
    ...r,
    max_amount_cents: r.max_amount_cents === null ? null : Number(r.max_amount_cents),
  }));
}

export interface SaveRuleInput {
  groupId: string;
  mode: ApprovalMode;
  category: string | null;
  maxAmountCents: number | null;
  docDays: number | null;
  ruleId?: string | null;
}

export const saveRule = (i: SaveRuleInput) =>
  run(
    db().rpc('guardar_regla', {
      p_group: i.groupId,
      p_mode: i.mode,
      p_category: i.category ?? undefined,
      p_max_amount_cents: i.maxAmountCents ?? undefined,
      p_doc_days: i.mode === 'urgent' ? (i.docDays ?? undefined) : undefined,
      p_rule: i.ruleId ?? undefined,
    }),
  ) as Promise<string>;

export const deleteRule = (id: string) => run(db().rpc('borrar_regla', { p_rule: id }));

export const setDecisionDays = (groupId: string, days: number) =>
  run(db().from('groups').update({ decision_days: days }).eq('id', groupId));

/** Qué cuenta sin preguntar y quién falta por aceptarlo. */
export const getAgreement = (groupId: string) =>
  run(db().rpc('acuerdo_reglas', { p_group: groupId })) as unknown as Promise<RulesAgreement>;

/** Se acepta lo que se ha visto (`hash`): si ha cambiado entre medias, el servidor lo dice. */
export const agreeRules = (groupId: string, agree: boolean, hash: string) =>
  run(db().rpc('acordar_reglas', { p_group: groupId, p_agree: agree, p_hash: hash }));

/** Miembros que han aceptado el silencio pactado. */
export async function listSilenceAgreements(groupId: string): Promise<string[]> {
  const rows = await run(
    db().from('group_agreements').select('member_id').eq('group_id', groupId).eq('kind', 'silence'),
  );
  return ((rows ?? []) as { member_id: string }[]).map((r) => r.member_id);
}

/** Devuelve si el silencio pactado queda activo (todos lo han aceptado). */
export const agreeSilence = (groupId: string, agree: boolean) =>
  run(db().rpc('pactar_silencio', { p_group: groupId, p_agree: agree })) as Promise<boolean>;

export const askInfo = (expenseId: string, question: string) =>
  run(db().rpc('pedir_informacion', { p_expense: expenseId, p_question: question }));

export const answerInfo = (expenseId: string, answer: string) =>
  run(db().rpc('responder_informacion', { p_expense: expenseId, p_answer: answer }));

export const disputeExpense = (expenseId: string, reason: string) =>
  run(db().rpc('disputar_gasto', { p_expense: expenseId, p_reason: reason }));

export const withdrawDispute = (expenseId: string) => run(db().rpc('retirar_disputa', { p_expense: expenseId }));

/**
 * Aplica los plazos vencidos del grupo (urgentes sin recibo, silencio pactado). Idempotente.
 * Si falla no bloquea la pantalla: se reintenta al volver.
 */
export async function reviewDeadlines(groupId: string): Promise<number> {
  if (!supabase || (await isGuestSession())) return 0;
  const { data, error } = await supabase.rpc('revisar_plazos', { p_group: groupId });
  return error ? 0 : (data ?? 0);
}
