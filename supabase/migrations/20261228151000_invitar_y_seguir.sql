-- =====================================================================
-- easycounts · Cuánta gente trae cada grupo y cuántos grupos siguen a los 30 días.
--
-- private.invitar_y_seguir(): solo recuentos, para el panel de Supabase; nadie la llama desde la app.
--   · Personas por grupo: quienes se unen con cuenta en los 7 primeros días, sin contar a quien lo creó. De los grupos
--     creados en los últimos 35 días que ya han tenido su semana entera.
--   · Siguen a los 30 días: alguien apuntó, decidió o pagó algo entre el día 24 y el 30 de vida del grupo. De los que
--     cumplieron 30 días en los últimos 28. Aceptar por silencio no cuenta.
-- No guarda nada nuevo. Prueba: invitar_y_seguir_test.sql. Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================
create or replace function private.invitar_y_seguir(p_hasta timestamptz default now()) returns jsonb
language sql stable security definer set search_path = '' as $$
  with nuevos as (
    select greatest(0, (select count(*) from public.group_members m
      where m.group_id = g.id and m.user_id is not null and m.joined_at < g.created_at + interval '7 days') - 1) as unidas
    from public.groups g
    where g.created_at >= p_hasta - interval '35 days' and g.created_at < p_hasta - interval '7 days'
  ),
  mes as (
    select g.id, g.created_at + interval '23 days' as desde, g.created_at + interval '30 days' as hasta
    from public.groups g
    where g.created_at >= p_hasta - interval '58 days' and g.created_at < p_hasta - interval '30 days'
  ),
  siguen as (
    select mes.id from mes where
      exists (select 1 from public.expenses e
              where e.group_id = mes.id and e.created_at >= mes.desde and e.created_at < mes.hasta)
      or exists (select 1 from public.expense_approvals d
              where d.group_id = mes.id and not d.by_silence and d.decided_at >= mes.desde and d.decided_at < mes.hasta)
      or exists (select 1 from public.settlements s
              where s.group_id = mes.id and s.created_at >= mes.desde and s.created_at < mes.hasta)
  )
  select jsonb_build_object(
    'grupos', (select count(*) from nuevos),
    'grupos_con_alguien', (select count(*) from nuevos where unidas > 0),
    'personas_por_grupo', (select round(avg(unidas), 2) from nuevos),
    'con_30_dias', (select count(*) from mes),
    'siguen_a_los_30_dias', (select count(*) from siguen),
    'siguen_por_ciento', (select round(100.0 * (select count(*) from siguen) / nullif(count(*), 0)) from mes));
$$;
revoke execute on function private.invitar_y_seguir(timestamptz) from public, anon, authenticated;
