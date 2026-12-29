// Generado desde Supabase (proyecto EasyCounts) el 21/12/2026 tras la fase 2 y ampliado a mano con la
// migración de la fase 3 (20261221120000_fase3_gastos). Al aplicarla se vuelve a generar.
// Se regenera con: npm run db:types
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '17.2';
  };
  public: {
    Tables: {
      billing_config: {
        Row: {
          beta_days: number;
          beta_open: boolean;
          currency: string;
          enabled: boolean;
          id: boolean;
          monthly_cents: number;
          referral_days: number;
          trial_days: number;
          updated_at: string;
          yearly_cents: number;
        };
        Insert: {
          group_id: string;
          seq: number;
          entity: string;
          entity_id: string;
          digest: string;
          prev_hash: string;
          hash: string;
        };
        Update: { group_id?: string };
        Relationships: [];
      };
      group_entitlements: {
        Row: {
          group_id: string;
          paid_by: string | null;
          premium_until: string;
          product: string | null;
          source: Database['public']['Enums']['premium_source'];
          trial_used: boolean;
          updated_at: string;
        };
        Insert: {
          group_id: string;
          seq: number;
          entity: string;
          entity_id: string;
          digest: string;
          prev_hash: string;
          hash: string;
        };
        Update: { group_id?: string };
        Relationships: [];
      };
      referral_codes: {
        Row: { code: string; created_at: string; credit_days: number; user_id: string };
        Insert: {
          group_id: string;
          seq: number;
          entity: string;
          entity_id: string;
          digest: string;
          prev_hash: string;
          hash: string;
        };
        Update: { group_id?: string };
        Relationships: [];
      };
      referral_redemptions: {
        Row: { activated_at: string | null; created_at: string; group_id: string; referrer: string };
        Insert: {
          group_id: string;
          seq: number;
          entity: string;
          entity_id: string;
          digest: string;
          prev_hash: string;
          hash: string;
        };
        Update: { group_id?: string };
        Relationships: [];
      };
      bank_waitlist: {
        Row: { bank_name: string | null; created_at: string; user_id: string };
        Insert: {
          group_id: string;
          seq: number;
          entity: string;
          entity_id: string;
          digest: string;
          prev_hash: string;
          hash: string;
        };
        Update: { group_id?: string };
        Relationships: [];
      };
      approval_rules: {
        Row: {
          category: string | null;
          created_at: string;
          created_by: string | null;
          doc_days: number | null;
          group_id: string;
          id: string;
          max_amount_cents: number | null;
          mode: Database['public']['Enums']['approval_mode'];
        };
        Insert: {
          category?: string | null;
          created_at?: string;
          created_by?: string | null;
          doc_days?: number | null;
          group_id: string;
          id?: string;
          max_amount_cents?: number | null;
          mode: Database['public']['Enums']['approval_mode'];
        };
        Update: {
          category?: string | null;
          created_at?: string;
          created_by?: string | null;
          doc_days?: number | null;
          group_id?: string;
          id?: string;
          max_amount_cents?: number | null;
          mode?: Database['public']['Enums']['approval_mode'];
        };
        Relationships: [];
      };
      group_budgets: {
        Row: {
          amount_cents: number;
          category: string | null;
          group_id: string;
          id: string;
          updated_at: string;
        };
        Insert: {
          amount_cents: number;
          category?: string | null;
          group_id: string;
          id?: string;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          category?: string | null;
          group_id?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      group_children: {
        Row: {
          archived_at: string | null;
          created_at: string;
          group_id: string;
          id: string;
          name: string;
        };
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          group_id: string;
          id?: string;
          name: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          group_id?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      ledger_chain: {
        Row: {
          created_at: string;
          digest: string;
          entity: string;
          entity_id: string;
          group_id: string;
          hash: string;
          prev_hash: string;
          seq: number;
        };
        Insert: {
          group_id: string;
          seq: number;
          entity: string;
          entity_id: string;
          digest: string;
          prev_hash: string;
          hash: string;
        };
        Update: { group_id?: string };
        Relationships: [];
      };
      group_safety: {
        Row: { group_id: string; no_messages: boolean };
        Insert: { group_id: string; no_messages?: boolean };
        Update: { group_id?: string; no_messages?: boolean };
        Relationships: [];
      };
      month_closings: {
        Row: {
          closed_at: string;
          closed_by: string | null;
          group_id: string;
          hash: string;
          id: string;
          month: string;
          snapshot: Json;
        };
        Insert: {
          closed_at?: string;
          closed_by?: string | null;
          group_id: string;
          hash: string;
          id?: string;
          month: string;
          snapshot: Json;
        };
        Update: {
          closed_at?: string;
          closed_by?: string | null;
          group_id?: string;
          hash?: string;
          id?: string;
          month?: string;
          snapshot?: Json;
        };
        Relationships: [];
      };
      split_presets: {
        Row: {
          basis_points: number;
          category: string | null;
          child_id: string | null;
          group_id: string;
          id: string;
          member_id: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          basis_points: number;
          category?: string | null;
          child_id?: string | null;
          group_id: string;
          member_id: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          basis_points?: number;
          category?: string | null;
          child_id?: string | null;
          group_id?: string;
          member_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      legal_reports: {
        Row: {
          content: Json;
          created_at: string;
          created_by: string | null;
          group_id: string;
          hash: string;
          id: string;
          period_from: string;
          period_to: string;
        };
        Insert: {
          content: Json;
          created_at?: string;
          created_by?: string | null;
          group_id: string;
          hash: string;
          id?: string;
          period_from: string;
          period_to: string;
        };
        Update: {
          content?: Json;
          created_at?: string;
          created_by?: string | null;
          group_id?: string;
          hash?: string;
          id?: string;
          period_from?: string;
          period_to?: string;
        };
        Relationships: [];
      };
      mediator_access_log: {
        Row: {
          accessed_at: string;
          grant_id: string;
          group_id: string;
          id: number;
        };
        Insert: {
          accessed_at?: string;
          grant_id: string;
          group_id: string;
          id?: number;
        };
        Update: {
          accessed_at?: string;
          grant_id?: string;
          group_id?: string;
          id?: number;
        };
        Relationships: [];
      };
      mediator_approvals: {
        Row: {
          approved_at: string;
          grant_id: string;
          group_id: string;
          member_id: string;
        };
        Insert: {
          approved_at?: string;
          grant_id: string;
          group_id: string;
          member_id: string;
        };
        Update: {
          approved_at?: string;
          grant_id?: string;
          group_id?: string;
          member_id?: string;
        };
        Relationships: [];
      };
      mediator_grants: {
        Row: {
          activated_at: string | null;
          created_at: string;
          created_by: string | null;
          days: number;
          expires_at: string | null;
          group_id: string;
          id: string;
          label: string;
          revoked_at: string | null;
          revoked_by: string | null;
          token_hash: string;
        };
        Insert: {
          activated_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          days: number;
          expires_at?: string | null;
          group_id: string;
          id?: string;
          label: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          token_hash: string;
        };
        Update: {
          activated_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          days?: number;
          expires_at?: string | null;
          group_id?: string;
          id?: string;
          label?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          token_hash?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          action: string;
          actor: string | null;
          created_at: string;
          data: NonNullable<Json>;
          entity: string;
          entity_id: string | null;
          group_id: string | null;
          id: number;
        };
        Insert: {
          action: string;
          actor?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          entity: string;
          entity_id?: string | null;
          group_id?: string | null;
          id?: never;
        };
        Update: {
          action?: string;
          actor?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          entity?: string;
          entity_id?: string | null;
          group_id?: string | null;
          id?: never;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_log_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      consent_events: {
        Row: {
          created_at: string;
          granted: boolean;
          id: number;
          kind: string;
          source: string;
          user_id: string;
          version: string;
        };
        Insert: {
          created_at?: string;
          granted: boolean;
          id?: never;
          kind: string;
          source?: string;
          user_id: string;
          version: string;
        };
        Update: {
          created_at?: string;
          granted?: boolean;
          id?: never;
          kind?: string;
          source?: string;
          user_id?: string;
          version?: string;
        };
        Relationships: [];
      };
      expense_approvals: {
        Row: {
          by_silence: boolean;
          decided_at: string | null;
          decision: Database['public']['Enums']['approval_decision'] | null;
          expense_id: string;
          group_id: string;
          member_id: string;
          reason: string | null;
          version: number;
        };
        Insert: {
          by_silence?: boolean;
          decided_at?: string | null;
          decision?: Database['public']['Enums']['approval_decision'] | null;
          expense_id: string;
          group_id: string;
          member_id: string;
          reason?: string | null;
          version: number;
        };
        Update: {
          by_silence?: boolean;
          decided_at?: string | null;
          decision?: Database['public']['Enums']['approval_decision'] | null;
          expense_id?: string;
          group_id?: string;
          member_id?: string;
          reason?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'expense_approvals_expense_id_fkey';
            columns: ['expense_id'];
            isOneToOne: false;
            referencedRelation: 'expenses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expense_approvals_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'group_members';
            referencedColumns: ['id'];
          },
        ];
      };
      expense_messages: {
        Row: {
          body: string;
          created_at: string;
          expense_id: string;
          group_id: string;
          id: string;
          kind: Database['public']['Enums']['expense_message_kind'];
          member_id: string | null;
        };
        Insert: {
          body: string;
          created_at?: string;
          expense_id: string;
          group_id: string;
          id?: string;
          kind: Database['public']['Enums']['expense_message_kind'];
          member_id?: string | null;
        };
        Update: {
          body?: string;
          created_at?: string;
          expense_id?: string;
          group_id?: string;
          id?: string;
          kind?: Database['public']['Enums']['expense_message_kind'];
          member_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'expense_messages_expense_id_fkey';
            columns: ['expense_id'];
            isOneToOne: false;
            referencedRelation: 'expenses';
            referencedColumns: ['id'];
          },
        ];
      };
      expense_preapprovals: {
        Row: {
          category: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by_member: string | null;
          decision_reason: string | null;
          description: string;
          group_id: string;
          id: string;
          max_amount_cents: number;
          note: string | null;
          requested_by_member: string;
          status: Database['public']['Enums']['preapproval_status'];
        };
        Insert: {
          category?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by_member?: string | null;
          decision_reason?: string | null;
          description: string;
          group_id: string;
          id?: string;
          max_amount_cents: number;
          note?: string | null;
          requested_by_member: string;
          status?: Database['public']['Enums']['preapproval_status'];
        };
        Update: {
          category?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by_member?: string | null;
          decision_reason?: string | null;
          description?: string;
          group_id?: string;
          id?: string;
          max_amount_cents?: number;
          note?: string | null;
          requested_by_member?: string;
          status?: Database['public']['Enums']['preapproval_status'];
        };
        Relationships: [];
      };
      expense_payers: {
        Row: { amount_cents: number; expense_id: string; member_id: string };
        Insert: { amount_cents: number; expense_id: string; member_id: string };
        Update: { amount_cents?: number; expense_id?: string; member_id?: string };
        Relationships: [
          {
            foreignKeyName: 'expense_payers_expense_id_fkey';
            columns: ['expense_id'];
            isOneToOne: false;
            referencedRelation: 'expenses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expense_payers_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'group_members';
            referencedColumns: ['id'];
          },
        ];
      };
      expense_shares: {
        Row: { amount_cents: number; expense_id: string; member_id: string; weight: number | null };
        Insert: {
          amount_cents: number;
          expense_id: string;
          member_id: string;
          weight?: number | null;
        };
        Update: {
          amount_cents?: number;
          expense_id?: string;
          member_id?: string;
          weight?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'expense_shares_expense_id_fkey';
            columns: ['expense_id'];
            isOneToOne: false;
            referencedRelation: 'expenses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expense_shares_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'group_members';
            referencedColumns: ['id'];
          },
        ];
      };
      expenses: {
        Row: {
          approval_mode: Database['public']['Enums']['approval_mode'] | null;
          decide_by: string | null;
          child_id: string | null;
          disputed_by: string | null;
          doc_due: string | null;
          rule_id: string | null;
          amount_cents: number;
          bank_transaction_id: string | null;
          category: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
          description: string;
          fx_rate: number;
          fx_date: string | null;
          fx_source: string | null;
          orig_amount_cents: number | null;
          orig_currency: string | null;
          group_amount_cents: number;
          group_id: string;
          id: string;
          is_extraordinary: boolean;
          note: string | null;
          preapproval_id: string | null;
          receipt_path: string | null;
          recurring_id: string | null;
          client_key: string | null;
          spent_at: string;
          split: Database['public']['Enums']['split_kind'];
          status: Database['public']['Enums']['expense_status'];
          updated_at: string;
          version: number;
        };
        Insert: {
          approval_mode?: Database['public']['Enums']['approval_mode'] | null;
          decide_by?: string | null;
          child_id?: string | null;
          disputed_by?: string | null;
          doc_due?: string | null;
          rule_id?: string | null;
          amount_cents: number;
          bank_transaction_id?: string | null;
          category?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
          description: string;
          fx_rate?: number;
          fx_date?: string | null;
          fx_source?: string | null;
          orig_amount_cents?: number | null;
          orig_currency?: string | null;
          group_amount_cents: number;
          group_id: string;
          id?: string;
          is_extraordinary?: boolean;
          note?: string | null;
          preapproval_id?: string | null;
          receipt_path?: string | null;
          recurring_id?: string | null;
          client_key?: string | null;
          spent_at?: string;
          split?: Database['public']['Enums']['split_kind'];
          status?: Database['public']['Enums']['expense_status'];
          updated_at?: string;
          version?: number;
        };
        Update: {
          approval_mode?: Database['public']['Enums']['approval_mode'] | null;
          decide_by?: string | null;
          child_id?: string | null;
          disputed_by?: string | null;
          doc_due?: string | null;
          rule_id?: string | null;
          amount_cents?: number;
          bank_transaction_id?: string | null;
          category?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
          description?: string;
          fx_rate?: number;
          fx_date?: string | null;
          fx_source?: string | null;
          orig_amount_cents?: number | null;
          orig_currency?: string | null;
          group_amount_cents?: number;
          group_id?: string;
          id?: string;
          is_extraordinary?: boolean;
          note?: string | null;
          preapproval_id?: string | null;
          receipt_path?: string | null;
          recurring_id?: string | null;
          client_key?: string | null;
          spent_at?: string;
          split?: Database['public']['Enums']['split_kind'];
          status?: Database['public']['Enums']['expense_status'];
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'expenses_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      group_agreements: {
        Row: { agreed_at: string; group_id: string; kind: string; member_id: string; terms: string[] };
        Insert: { agreed_at?: string; group_id: string; kind: string; member_id: string; terms?: string[] };
        Update: { agreed_at?: string; group_id?: string; kind?: string; member_id?: string; terms?: string[] };
        Relationships: [];
      };
      group_join_requests: {
        Row: {
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          display_name: string;
          group_id: string;
          id: string;
          invitation_id: string;
          role: Database['public']['Enums']['member_role'];
          status: string;
          user_id: string;
        };
        Insert: {
          group_id: string;
          seq: number;
          entity: string;
          entity_id: string;
          digest: string;
          prev_hash: string;
          hash: string;
        };
        Update: { group_id?: string };
        Relationships: [];
      };
      group_invitations: {
        Row: {
          created_at: string;
          created_by: string | null;
          expires_at: string;
          group_id: string;
          id: string;
          max_uses: number;
          needs_approval: boolean;
          revoked_at: string | null;
          role: Database['public']['Enums']['member_role'];
          token_hash: string;
          uses: number;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          group_id: string;
          id?: string;
          max_uses?: number;
          needs_approval?: boolean;
          revoked_at?: string | null;
          role?: Database['public']['Enums']['member_role'];
          token_hash: string;
          uses?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          group_id?: string;
          id?: string;
          max_uses?: number;
          needs_approval?: boolean;
          revoked_at?: string | null;
          role?: Database['public']['Enums']['member_role'];
          token_hash?: string;
          uses?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'group_invitations_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      group_members: {
        Row: {
          default_basis_points: number | null;
          default_shares: number;
          display_name: string;
          group_id: string;
          id: string;
          joined_at: string;
          left_at: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string | null;
        };
        Insert: {
          default_basis_points?: number | null;
          default_shares?: number;
          display_name: string;
          group_id: string;
          id?: string;
          joined_at?: string;
          left_at?: string | null;
          role?: Database['public']['Enums']['member_role'];
          user_id?: string | null;
        };
        Update: {
          default_basis_points?: number | null;
          default_shares?: number;
          display_name?: string;
          group_id?: string;
          id?: string;
          joined_at?: string;
          left_at?: string | null;
          role?: Database['public']['Enums']['member_role'];
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'group_members_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      groups: {
        Row: {
          archived_at: string | null;
          auto_accept: boolean;
          created_at: string;
          created_by: string | null;
          currency: string;
          decision_days: number;
          id: string;
          kind: Database['public']['Enums']['group_kind'];
          name: string;
          requires_approval: boolean;
          updated_at: string;
        };
        Insert: {
          archived_at?: string | null;
          auto_accept?: boolean;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          decision_days?: number;
          id?: string;
          kind?: Database['public']['Enums']['group_kind'];
          name: string;
          requires_approval?: boolean;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          auto_accept?: boolean;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          decision_days?: number;
          id?: string;
          kind?: Database['public']['Enums']['group_kind'];
          name?: string;
          requires_approval?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      notification_prefs: {
        Row: {
          group_id: string;
          member_id: string;
          muted: boolean;
          muted_kinds: Database['public']['Enums']['notice_kind'][];
          updated_at: string;
          user_id: string;
        };
        Insert: { [_ in never]: never };
        Update: { [_ in never]: never };
        Relationships: [];
      };
      profiles: {
        Row: {
          adult_confirmed_at: string | null;
          avatar_url: string | null;
          consent_version: string | null;
          created_at: string;
          default_currency: string;
          display_name: string;
          id: string;
          locale: string;
          marketing_opt_in: boolean;
          marketing_updated_at: string | null;
          must_confirm_age: boolean;
          privacy_accepted_at: string | null;
          terms_accepted_at: string | null;
          updated_at: string;
        };
        Insert: {
          adult_confirmed_at?: string | null;
          avatar_url?: string | null;
          consent_version?: string | null;
          created_at?: string;
          default_currency?: string;
          display_name: string;
          id: string;
          locale?: string;
          marketing_opt_in?: boolean;
          marketing_updated_at?: string | null;
          must_confirm_age?: boolean;
          privacy_accepted_at?: string | null;
          terms_accepted_at?: string | null;
          updated_at?: string;
        };
        Update: {
          adult_confirmed_at?: string | null;
          avatar_url?: string | null;
          consent_version?: string | null;
          created_at?: string;
          default_currency?: string;
          display_name?: string;
          id?: string;
          locale?: string;
          marketing_opt_in?: boolean;
          marketing_updated_at?: string | null;
          must_confirm_age?: boolean;
          privacy_accepted_at?: string | null;
          terms_accepted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      recurring_expenses: {
        Row: {
          active: boolean;
          amount_cents: number;
          anchor_on: string;
          category: string | null;
          child_id: string | null;
          client_key: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          description: string;
          frequency: Database['public']['Enums']['recurrence'];
          generated_count: number;
          group_id: string;
          id: string;
          members: string[];
          next_on: string;
          payer_member: string;
          source_expense: string | null;
          split: Database['public']['Enums']['split_kind'];
          updated_at: string;
          weights: number[] | null;
        };
        Insert: { [_ in never]: never };
        Update: { [_ in never]: never };
        Relationships: [];
      };
      settlements: {
        Row: {
          amount_cents: number;
          created_at: string;
          created_by: string | null;
          from_member: string;
          group_id: string;
          id: string;
          method: Database['public']['Enums']['settlement_method'];
          note: string | null;
          settled_on: string;
          to_member: string;
          void_reason: string | null;
          client_key: string | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        Insert: {
          amount_cents: number;
          created_at?: string;
          created_by?: string | null;
          from_member: string;
          group_id: string;
          id?: string;
          method?: Database['public']['Enums']['settlement_method'];
          note?: string | null;
          settled_on?: string;
          to_member: string;
          void_reason?: string | null;
          client_key?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          created_by?: string | null;
          from_member?: string;
          group_id?: string;
          id?: string;
          method?: Database['public']['Enums']['settlement_method'];
          note?: string | null;
          settled_on?: string;
          to_member?: string;
          void_reason?: string | null;
          client_key?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'settlements_from_member_fkey';
            columns: ['from_member'];
            isOneToOne: false;
            referencedRelation: 'group_members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'settlements_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'settlements_to_member_fkey';
            columns: ['to_member'];
            isOneToOne: false;
            referencedRelation: 'group_members';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      acordar_reglas: { Args: { p_group: string; p_agree: boolean; p_hash: string }; Returns: Json };
      acuerdo_reglas: { Args: { p_group: string }; Returns: Json };
      guardar_regla: {
        Args: {
          p_group: string;
          p_mode: Database['public']['Enums']['approval_mode'];
          p_category?: string;
          p_max_amount_cents?: number;
          p_doc_days?: number;
          p_rule?: string;
        };
        Returns: string;
      };
      guardar_hijo: { Args: { p_group: string; p_name: string; p_child?: string }; Returns: string };
      archivar_hijo: { Args: { p_child: string }; Returns: undefined };
      asignar_hijo: { Args: { p_expense: string; p_child: string | null }; Returns: undefined };
      fijar_reparto_pactado: {
        Args: { p_group: string; p_category: string | null; p_child: string | null; p_values: Json };
        Returns: undefined;
      };
      fijar_presupuesto: {
        Args: { p_group: string; p_category: string | null; p_amount_cents: number | null };
        Returns: undefined;
      };
      cerrar_mes: { Args: { p_group: string; p_month: string }; Returns: string };
      verificar_cierre: { Args: { p_closing: string }; Returns: boolean };
      generar_informe: { Args: { p_group: string; p_from: string; p_to: string }; Returns: string };
      descargar_informe: { Args: { p_report: string }; Returns: string };
      comprobar_registro: { Args: { p_group: string }; Returns: Json };
      historial_permisos: { Args: { p_group: string }; Returns: Json };
      verificar_huella: { Args: { p_hash: string }; Returns: Json };
      cambiar_sin_mensajes: { Args: { p_group: string; p_on: boolean }; Returns: undefined };
      verificar_informe: { Args: { p_report: string }; Returns: boolean };
      proponer_mediador: {
        Args: { p_group: string; p_label: string; p_days?: number };
        Returns: { grant_id: string; token: string }[];
      };
      aprobar_mediador: { Args: { p_grant: string }; Returns: number };
      revocar_mediador: { Args: { p_grant: string }; Returns: undefined };
      ver_como_mediador: { Args: { p_token: string }; Returns: Json };
      borrar_regla: { Args: { p_rule: string }; Returns: undefined };
      pactar_silencio: { Args: { p_group: string; p_agree: boolean }; Returns: boolean };
      pedir_informacion: { Args: { p_expense: string; p_question: string }; Returns: undefined };
      responder_informacion: { Args: { p_expense: string; p_answer: string }; Returns: undefined };
      disputar_gasto: { Args: { p_expense: string; p_reason: string }; Returns: undefined };
      retirar_disputa: { Args: { p_expense: string }; Returns: undefined };
      revisar_plazos: { Args: { p_group: string }; Returns: number };
      anadir_miembro_sin_cuenta: { Args: { p_group: string; p_name: string }; Returns: string };
      adjuntar_recibo: { Args: { p_expense: string; p_path: string }; Returns: undefined };
      borrar_recibo: { Args: { p_expense: string; p_path: string }; Returns: string };
      borrar_mis_recibos: { Args: Record<string, never>; Returns: string[] };
      metas: {
        Args: { p_group: string };
        Returns: {
          id: string;
          name: string;
          target_cents: number;
          saved_cents: number;
          mine_cents: number;
          created_at: string;
        }[];
      };
      guardar_meta: {
        Args: { p_group: string; p_name: string; p_amount_cents: number; p_id?: string; p_client_key?: string };
        Returns: string;
      };
      apuntar_en_meta: {
        Args: { p_id: string; p_amount_cents: number; p_client_key?: string };
        Returns: undefined;
      };
      archivar_meta: { Args: { p_id: string }; Returns: undefined };
      mis_finanzas: { Args: { p_from?: string }; Returns: Json };
      guardar_apunte: {
        Args: {
          p_kind: string;
          p_concept: string;
          p_amount_cents: number;
          p_date: string;
          p_category?: string;
          p_currency?: string;
          p_id?: string;
          p_client_key?: string;
          p_fixed?: string;
          p_fixed_on?: string;
        };
        Returns: string;
      };
      borrar_apunte: { Args: { p_id: string }; Returns: undefined };
      guardar_fijo: {
        Args: {
          p_kind: string;
          p_concept: string;
          p_amount_cents: number;
          p_every: string;
          p_anchor: string;
          p_from: string;
          p_category?: string;
          p_currency?: string;
          p_id?: string;
          p_client_key?: string;
        };
        Returns: string;
      };
      parar_fijo: { Args: { p_id: string; p_until?: string }; Returns: undefined };
      borrar_fijo: { Args: { p_id: string }; Returns: undefined };
      guardar_limite: {
        Args: { p_category: string; p_amount_cents: number | null; p_currency?: string };
        Returns: undefined;
      };
      guardar_mi_meta: {
        Args: {
          p_name: string;
          p_target_cents: number;
          p_by?: string;
          p_currency?: string;
          p_id?: string;
          p_client_key?: string;
        };
        Returns: string;
      };
      apartar_en_mi_meta: {
        Args: { p_id: string; p_amount_cents: number; p_date: string; p_client_key?: string };
        Returns: undefined;
      };
      quitar_mi_meta: { Args: { p_id: string; p_back?: boolean }; Returns: undefined };
      mis_metas: {
        Args: Record<string, never>;
        Returns: { goal: string; group_id: string; amount_cents: number; created_at: string }[];
      };
      mis_recibos: {
        Args: { p_expense?: string };
        Returns: {
          path: string;
          expense_id: string;
          group_id: string;
          current: boolean;
          bytes: number | null;
          uploaded_at: string;
        }[];
      };
      canal_de_denuncias: { Args: Record<string, never>; Returns: Json };
      consultar_denuncia: { Args: { p_code: string }; Returns: Json };
      denunciar: {
        Args: { p_reason: string; p_client_key: string; p_expense?: string; p_member?: string; p_description?: string };
        Returns: string;
      };
      denunciar_sin_cuenta: {
        Args: { p_reason: string; p_label: string; p_description: string; p_client_key: string; p_note?: string };
        Returns: string;
      };
      mis_denuncias: { Args: Record<string, never>; Returns: Record<string, Json>[] };
      mis_otros_datos: { Args: Record<string, never>; Returns: Json };
      quitar_recibo: { Args: { p_expense: string }; Returns: string };
      anular_liquidacion: { Args: { p_reason?: string; p_settlement: string }; Returns: undefined };
      archivar_grupo: { Args: { p_archived?: boolean; p_group: string }; Returns: undefined };
      borrar_recurrente: { Args: { p_id: string }; Returns: undefined };
      guardar_token_push: { Args: { p_token: string; p_platform: string }; Returns: undefined };
      borrar_token_push: { Args: { p_token: string }; Returns: undefined };
      es_premium: { Args: { p_group: string }; Returns: boolean };
      mi_codigo_referido: { Args: Record<PropertyKey, never>; Returns: string };
      canjear_referido: { Args: { p_group: string; p_code: string }; Returns: undefined };
      usar_dias_referido: { Args: { p_group: string }; Returns: string };
      apuntarme_lista_banco: { Args: { p_bank?: string }; Returns: undefined };
      salir_lista_banco: { Args: Record<PropertyKey, never>; Returns: undefined };
      guardar_avisos: {
        Args: { p_group: string; p_muted: boolean; p_muted_kinds: Database['public']['Enums']['notice_kind'][] };
        Returns: undefined;
      };
      generar_recurrentes: { Args: { p_group: string }; Returns: number };
      registrar_error: {
        Args: { p_kind: string; p_label: string; p_path: string; p_platform: string; p_version: string };
        Returns: undefined;
      };
      registrar_eventos: { Args: { p_events: Json }; Returns: number };
      guardar_recurrente: {
        Args: {
          p_amount_cents: number;
          p_category?: string;
          p_client_key?: string;
          p_description: string;
          p_frequency: Database['public']['Enums']['recurrence'];
          p_group: string;
          p_id?: string;
          p_members: string[];
          p_payer: string;
          p_split?: Database['public']['Enums']['split_kind'];
          p_start_on: string;
          p_weights?: number[];
        };
        Returns: string;
      };
      hacer_recurrente: {
        Args: {
          p_client_key?: string;
          p_expense: string;
          p_frequency: Database['public']['Enums']['recurrence'];
          p_version?: number;
        };
        Returns: string;
      };
      guardar_gasto_recurrente: {
        Args: {
          p_amount_cents: number;
          p_category?: string;
          p_child?: string;
          p_client_key: string;
          p_description: string;
          p_frequency: Database['public']['Enums']['recurrence'];
          p_fx_date?: string;
          p_fx_rate?: number;
          p_fx_source?: string;
          p_group: string;
          p_note?: string;
          p_orig_amount_cents?: number;
          p_orig_currency?: string;
          p_payers: Json;
          p_shares: Json;
          p_spent_at: string;
          p_split: Database['public']['Enums']['split_kind'];
        };
        Returns: string;
      };
      pausar_recurrente: { Args: { p_active: boolean; p_id: string }; Returns: undefined };
      borrar_gasto: { Args: { p_expense: string; p_reason?: string }; Returns: undefined };
      borrar_mi_cuenta: { Args: Record<PropertyKey, never>; Returns: undefined };
      borrar_mi_cuenta_invitado: { Args: Record<PropertyKey, never>; Returns: undefined };
      unirse_como_invitado: { Args: { p_token: string; p_member?: string; p_name?: string }; Returns: string };
      decidir_gasto_invitado: {
        Args: { p_expense: string; p_accept: boolean; p_reason?: string; p_version?: number };
        Returns: Database['public']['Enums']['expense_status'];
      };
      cambiar_marketing: { Args: { p_opt_in: boolean }; Returns: undefined };
      cambiar_rol: {
        Args: { p_member: string; p_role: Database['public']['Enums']['member_role'] };
        Returns: undefined;
      };
      confirmar_edad: { Args: { p_version: string }; Returns: undefined };
      confirmar_liquidacion: { Args: { p_settlement: string }; Returns: undefined };
      crear_grupo: {
        Args: {
          p_currency?: string;
          p_kind?: Database['public']['Enums']['group_kind'];
          p_name: string;
          p_requires_approval?: boolean;
        };
        Returns: string;
      };
      crear_invitacion: {
        Args: {
          p_days?: number;
          p_group: string;
          p_max_uses?: number;
          p_needs_approval?: boolean;
          p_role?: Database['public']['Enums']['member_role'];
        };
        Returns: { expires_at: string; invitation_id: string; needs_approval: boolean; token: string }[];
      };
      decidir_entrada: { Args: { p_accept: boolean; p_member?: string; p_request: string }; Returns: undefined };
      pedir_entrada: { Args: { p_name?: string; p_token: string }; Returns: string };
      decidir_gasto: {
        Args: { p_accept: boolean; p_expense: string; p_reason?: string; p_version?: number };
        Returns: Database['public']['Enums']['expense_status'];
      };
      decidir_preaprobacion: {
        Args: { p_accept: boolean | null; p_preapproval: string; p_reason?: string };
        Returns: Database['public']['Enums']['preapproval_status'];
      };
      fijar_porcentajes: { Args: { p_group: string; p_values: Json }; Returns: undefined };
      guardar_gasto: {
        Args: {
          p_amount_cents: number;
          p_category?: string;
          p_client_key?: string;
          p_description: string;
          p_expense?: string;
          p_fx_date?: string;
          p_fx_rate?: number;
          p_fx_source?: string;
          p_group: string;
          p_is_extraordinary?: boolean;
          p_note?: string;
          p_orig_amount_cents?: number;
          p_orig_currency?: string;
          p_payers: Json;
          p_preapproval?: string;
          p_shares: Json;
          p_spent_at?: string;
          p_split?: Database['public']['Enums']['split_kind'];
        };
        Returns: string;
      };
      pedir_preaprobacion: {
        Args: {
          p_category?: string;
          p_description: string;
          p_group: string;
          p_max_amount_cents: number;
          p_note?: string;
        };
        Returns: string;
      };
      quitar_miembro: { Args: { p_member: string }; Returns: undefined };
      registrar_liquidacion: {
        Args: {
          p_amount_cents: number;
          p_client_key?: string;
          p_from: string;
          p_group: string;
          p_method?: Database['public']['Enums']['settlement_method'];
          p_note?: string;
          p_settled_on?: string;
          p_to: string;
        };
        Returns: string;
      };
      registrar_consentimientos: {
        Args: { p_marketing: boolean; p_version: string };
        Returns: undefined;
      };
      renombrar_miembro: { Args: { p_member: string; p_name: string }; Returns: undefined };
      revocar_invitacion: { Args: { p_invitation: string }; Returns: undefined };
      saldos_grupo: {
        Args: { p_group: string };
        Returns: {
          member_id: string;
          net_cents: number;
          owed_cents: number;
          paid_cents: number;
          settled_cents: number;
        }[];
      };
      salir_del_grupo: { Args: { p_group: string }; Returns: undefined };
      unirse_con_invitacion: { Args: { p_member?: string; p_token: string }; Returns: string };
      ver_invitacion: {
        Args: { p_token: string };
        Returns: {
          already_member: boolean;
          currency: string;
          group_id: string;
          group_kind: Database['public']['Enums']['group_kind'];
          group_name: string;
          invited_by: string;
          members: number;
          needs_approval: boolean;
          request_status: string | null;
          role: Database['public']['Enums']['member_role'];
          status: string;
          unclaimed: Json;
        }[];
      };
    };
    Enums: {
      premium_source: 'trial' | 'beta' | 'referral' | 'store' | 'stripe' | 'gift';
      approval_decision: 'accepted' | 'rejected' | 'info';
      approval_mode: 'preapproved' | 'ask' | 'inform' | 'urgent';
      expense_message_kind: 'question' | 'answer' | 'dispute' | 'withdrawn' | 'system';
      expense_status: 'pending' | 'accepted' | 'rejected' | 'disputed';
      group_kind: 'piso' | 'pareja' | 'viaje' | 'coparentalidad' | 'familia' | 'amigos' | 'evento' | 'otro';
      member_role: 'owner' | 'admin' | 'member' | 'observer';
      notice_kind: 'expense_to_decide' | 'expense_decided' | 'settlement' | 'recurring' | 'reminder' | 'month_ready';
      preapproval_status: 'pending' | 'approved' | 'rejected' | 'used' | 'cancelled';
      recurrence: 'weekly' | 'monthly' | 'yearly';
      settlement_method: 'efectivo' | 'bizum' | 'transferencia' | 'tarjeta' | 'otro';
      split_kind: 'equal' | 'percent' | 'shares' | 'exact';
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database['public'];

export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row'];
export type TablesInsert<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Update'];
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T];

export const Constants = {
  public: {
    Enums: {
      approval_decision: ['accepted', 'rejected', 'info'],
      approval_mode: ['preapproved', 'ask', 'inform', 'urgent'],
      expense_message_kind: ['question', 'answer', 'dispute', 'withdrawn', 'system'],
      expense_status: ['pending', 'accepted', 'rejected', 'disputed'],
      group_kind: ['piso', 'pareja', 'viaje', 'coparentalidad', 'familia', 'amigos', 'evento', 'otro'],
      member_role: ['owner', 'admin', 'member', 'observer'],
      notice_kind: ['expense_to_decide', 'expense_decided', 'settlement', 'recurring', 'reminder', 'month_ready'],
      preapproval_status: ['pending', 'approved', 'rejected', 'used', 'cancelled'],
      recurrence: ['weekly', 'monthly', 'yearly'],
      settlement_method: ['efectivo', 'bizum', 'transferencia', 'tarjeta', 'otro'],
      split_kind: ['equal', 'percent', 'shares', 'exact'],
    },
  },
} as const;
