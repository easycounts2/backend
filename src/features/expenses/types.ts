/** Gastos, aprobaciones, saldos y liquidaciones tal como los devuelve Supabase (fase 3). */
export type SplitKind = 'equal' | 'percent' | 'shares' | 'exact';
export type ExpenseStatus = 'pending' | 'accepted' | 'rejected' | 'disputed';
/** 'info' = pidió información sin rechazar; sigue pendiente. */
export type ApprovalDecision = 'accepted' | 'rejected' | 'info';
/** Cómo se aprueba un gasto según las reglas del grupo (migración fase2_reglas). */
export type ApprovalMode = 'preapproved' | 'ask' | 'inform' | 'urgent';
export type ExpenseMessageKind = 'question' | 'answer' | 'dispute' | 'withdrawn' | 'system';
export type SettlementMethod = 'efectivo' | 'bizum' | 'transferencia' | 'tarjeta' | 'otro';
export type PreapprovalStatus = 'pending' | 'approved' | 'rejected' | 'used' | 'cancelled';

export interface ExpensePart {
  member_id: string;
  amount_cents: number;
  weight?: number | null;
}

export interface Approval {
  member_id: string;
  decision: ApprovalDecision | null;
  reason: string | null;
  decided_at: string | null;
  /** Aceptado porque venció el plazo con silencio pactado. */
  by_silence: boolean;
}

export interface ExpenseMessage {
  id: string;
  member_id: string | null;
  kind: ExpenseMessageKind;
  body: string;
  created_at: string;
}

export interface Expense {
  id: string;
  group_id: string;
  description: string;
  category: string | null;
  amount_cents: number;
  currency: string;
  split: SplitKind;
  status: ExpenseStatus;
  is_extraordinary: boolean;
  spent_at: string;
  note: string | null;
  version: number;
  created_by: string | null;
  created_at: string;
  preapproval_id: string | null;
  receipt_path: string | null;
  /** Hijo al que corresponde (coparentalidad). */
  child_id?: string | null;
  approval_mode: ApprovalMode | null;
  /** Fecha límite para decidir (pedir permiso) o para disputar (solo informar). */
  decide_by: string | null;
  /** Urgente: fecha límite para adjuntar el recibo. */
  doc_due: string | null;
  /** Regla que lo apuntó o que nació de él. La regla puede estar ya borrada. */
  recurring_id?: string | null;
  disputed_by: string | null;
  /** Pagado en otra divisa (fase 4): todo lo demás está en la divisa del grupo. */
  fx_rate?: number | null;
  orig_amount_cents?: number | null;
  orig_currency?: string | null;
  fx_date?: string | null;
  fx_source?: 'ecb' | 'manual' | null;
  payers: ExpensePart[];
  shares: ExpensePart[];
  approvals: Approval[];
  messages: ExpenseMessage[];
}

export interface BalanceRow {
  member_id: string;
  paid_cents: number;
  owed_cents: number;
  settled_cents: number;
  net_cents: number;
}

export interface Settlement {
  id: string;
  group_id: string;
  from_member: string;
  to_member: string;
  amount_cents: number;
  method: SettlementMethod;
  settled_on: string;
  note: string | null;
  created_by: string | null;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
  confirmed_at: string | null;
  confirmed_by: string | null;
}

export interface Preapproval {
  id: string;
  group_id: string;
  requested_by_member: string;
  description: string;
  category: string | null;
  max_amount_cents: number;
  note: string | null;
  status: PreapprovalStatus;
  decided_by_member: string | null;
  decision_reason: string | null;
  created_at: string;
  decided_at: string | null;
}

export type Recurrence = 'weekly' | 'monthly' | 'yearly';

/** Regla que apunta el mismo gasto cada semana, mes o año (ver migración fase0_recurrentes). */
export interface RecurringExpense {
  id: string;
  group_id: string;
  description: string;
  category: string | null;
  amount_cents: number;
  payer_member: string;
  members: string[];
  /** Peso de cada persona de `members`: puntos básicos (percent), partes (shares) o céntimos (exact). Null: iguales. */
  weights?: number[] | null;
  /** Ausente antes de la migración repetir_un_gasto: ver `ruleSplit`. */
  split?: SplitKind;
  child_id?: string | null;
  source_expense?: string | null;
  frequency: Recurrence;
  anchor_on: string;
  next_on: string;
  active: boolean;
  /** Null si quien la creó ha borrado su cuenta. */
  created_by: string | null;
}

/** Regla del grupo: la de su categoría manda sobre la general; dentro, la de umbral más bajo. */
export interface ApprovalRule {
  id: string;
  group_id: string;
  category: string | null;
  max_amount_cents: number | null;
  mode: ApprovalMode;
  doc_days: number | null;
  created_at: string;
}
