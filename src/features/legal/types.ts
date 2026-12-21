/** Contenido del informe legal tal y como lo genera el servidor (private.legal_content). */
export interface LegalPerson {
  name: string;
  amount_cents: number;
}

export interface LegalExpense {
  id: string;
  spent_at: string;
  description: string;
  category: string | null;
  child: string | null;
  amount_cents: number;
  status: 'pending' | 'accepted' | 'rejected' | 'disputed';
  approval_mode: string | null;
  extraordinary: boolean;
  note: string | null;
  has_receipt: boolean;
  created_at: string;
  deleted_at: string | null;
  deleted_reason: string | null;
  payers: LegalPerson[];
  shares: LegalPerson[];
  decisions: {
    name: string;
    decision: string | null;
    reason: string | null;
    decided_at: string | null;
    by_silence: boolean;
  }[];
  messages: { name: string | null; kind: string; body: string; at: string }[];
}

export interface LegalSettlement {
  settled_on: string;
  from: string;
  to: string;
  amount_cents: number;
  method: 'efectivo' | 'bizum' | 'transferencia' | 'tarjeta' | 'otro';
  note: string | null;
  confirmed_at: string | null;
  voided_at: string | null;
  void_reason: string | null;
}

export interface LegalContent {
  group: { name: string; kind: string; currency: string };
  period: { from: string; to: string };
  generated_at: string;
  members: { name: string; role: string; joined_at: string; left_at: string | null; has_account: boolean }[];
  expenses: LegalExpense[];
  settlements: LegalSettlement[];
  rules: { category: string | null; max_amount_cents: number | null; mode: string; doc_days: number | null }[];
  silence_agreed: boolean;
  balances_now: Record<string, number>;
  access?: { label: string; expires_at: string };
}

export interface LegalReport {
  id: string;
  group_id: string;
  period_from: string;
  period_to: string;
  created_at: string;
  content: LegalContent;
  hash: string;
}

export interface MediatorGrant {
  id: string;
  group_id: string;
  label: string;
  days: number;
  created_at: string;
  activated_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  approvals: { member_id: string }[];
  accesses: { count: number }[];
}

export type GrantState = 'proposed' | 'active' | 'expired' | 'revoked';
