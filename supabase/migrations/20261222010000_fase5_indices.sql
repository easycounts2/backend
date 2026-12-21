-- =====================================================================
-- Fase 5 · Rendimiento (avisos del asesor de Supabase, 21/12/2026).
--   · Índice para cada clave ajena que no tenía uno (18): borrar un grupo, un miembro o
--     un usuario ya no recorre tablas enteras, y las consultas por esas columnas van directas.
--   · split_presets tenía clave única pero no clave primaria: se añade un id.
-- No cambia datos ni permisos. Se puede repetir sin efecto (if not exists).
-- =====================================================================
create index if not exists approval_rules_created_by_idx on public.approval_rules (created_by);
create index if not exists expense_messages_group_id_idx on public.expense_messages (group_id);
create index if not exists expense_messages_member_id_idx on public.expense_messages (member_id);
create index if not exists expenses_child_id_idx on public.expenses (child_id);
create index if not exists expenses_disputed_by_idx on public.expenses (disputed_by);
create index if not exists expenses_rule_id_idx on public.expenses (rule_id);
create index if not exists group_agreements_member_id_idx on public.group_agreements (member_id);
create index if not exists legal_reports_created_by_idx on public.legal_reports (created_by);
create index if not exists mediator_access_log_grant_id_idx on public.mediator_access_log (grant_id);
create index if not exists mediator_access_log_group_id_idx on public.mediator_access_log (group_id);
create index if not exists mediator_approvals_group_id_idx on public.mediator_approvals (group_id);
create index if not exists mediator_approvals_member_id_idx on public.mediator_approvals (member_id);
create index if not exists mediator_grants_created_by_idx on public.mediator_grants (created_by);
create index if not exists mediator_grants_revoked_by_idx on public.mediator_grants (revoked_by);
create index if not exists month_closings_closed_by_idx on public.month_closings (closed_by);
create index if not exists settlements_confirmed_by_idx on public.settlements (confirmed_by);
create index if not exists split_presets_child_id_idx on public.split_presets (child_id);
create index if not exists split_presets_member_id_idx on public.split_presets (member_id);

alter table public.split_presets add column if not exists id uuid not null default gen_random_uuid();
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.split_presets'::regclass and contype = 'p') then
    alter table public.split_presets add constraint split_presets_pkey primary key (id);
  end if;
end $$;
