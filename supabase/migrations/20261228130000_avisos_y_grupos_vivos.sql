-- =====================================================================
-- easycounts · Dos avisos con motivo y la medida de «grupos vivos» (plan de hábito, 28/12/2026).
--
-- 1. «Queda una cuenta por cerrar»: como mucho UNO POR SEMANA Y PERSONA, tenga los grupos que tenga, y solo a quien
--    le toca pagar y lleva tres días sin movimiento en ese grupo. Nunca en coparentalidad ni con «sin mensajes»:
--    ahí un recordatorio presiona.
-- 2. «El resumen del mes está listo»: el día 1, uno por persona, si algún grupo suyo tuvo gastos aceptados.
-- 3. private.grupos_vivos(): cuántos grupos se usan de verdad. Solo recuentos; nadie la llama desde la app.
-- 4. El catálogo de métricas admite desde qué pantalla se apunta un gasto.
--
-- Usan la bandeja de salida: sin nombres, conceptos ni importes, y respetando lo silenciado. Sin móvil con avisos
-- activados no se apunta nada. Se envían de día (10:00-11:00 en España).
-- Prueba: avisos_y_grupos_vivos_test.sql. Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================

-- Se puede añadir dentro de la transacción mientras no se use en ella: las funciones de abajo son plpgsql y no lo
-- evalúan hasta que se llaman.
alter type public.notice_kind add value if not exists 'month_ready';

-- ---------- 1. Saldo pendiente ----------
create or replace function private.recordar_saldos() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  x record; n integer := 0;
  semana text := to_char(now() at time zone 'Europe/Madrid', 'IYYY-IW');
begin
  for x in
    select distinct on (m.user_id) m.id, m.user_id
    from public.groups g
    join public.group_members m on m.group_id = g.id and m.left_at is null and m.user_id is not null
    cross join lateral (select b.net_cents from private.group_balances(g.id) b where b.member_id = m.id) s
    where g.archived_at is null and g.kind <> 'coparentalidad' and not private.no_messages(g.id)
      and exists (select 1 from public.push_tokens t where t.user_id = m.user_id)
      and private.quiere_aviso(m.id, 'reminder') and s.net_cents < 0
      and greatest(
        (select max(e.created_at) from public.expenses e where e.group_id = g.id and e.deleted_at is null),
        (select max(p.created_at) from public.settlements p where p.group_id = g.id)
      ) < now() - interval '3 days'
      -- Aunque la tarea se repita, una persona no recibe dos en la misma semana.
      and not exists (select 1 from private.outbox o where o.dedupe like format('saldo:%s:%s:%%', semana, m.user_id))
    order by m.user_id, s.net_cents, m.id
  loop
    perform private.encolar_aviso(x.id, 'reminder', 'saldo', format('saldo:%s:%s', semana, x.user_id));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------- 2. Resumen del mes ----------
create or replace function private.avisar_mes() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  x record; n integer := 0;
  este date := date_trunc('month', now() at time zone 'Europe/Madrid')::date;
  mes text := to_char(este - 1, 'YYYY-MM');
begin
  for x in
    select distinct on (m.user_id) m.id, m.user_id
    from public.groups g
    join public.group_members m on m.group_id = g.id and m.left_at is null and m.user_id is not null
    where g.archived_at is null and not private.no_messages(g.id)
      and exists (select 1 from public.push_tokens t where t.user_id = m.user_id)
      and private.quiere_aviso(m.id, 'month_ready')
      and exists (select 1 from public.expenses e where e.group_id = g.id and e.deleted_at is null
                  and e.status = 'accepted' and e.spent_at >= (este - interval '1 month')::date and e.spent_at < este)
      and not exists (select 1 from private.outbox o where o.dedupe like format('mes:%s:%s:%%', mes, m.user_id))
    order by m.user_id, m.id
  loop
    perform private.encolar_aviso(x.id, 'month_ready', 'mes', format('mes:%s:%s', mes, x.user_id));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------- 3. Grupos vivos ----------
-- Vivo = 3 gastos o más y 2 personas con cuenta que han hecho algo (apuntar, decidir o pagar) en 28 días.
-- Activado = el grupo llegó a 2 personas con cuenta y 3 gastos en sus primeros 7 días.
create or replace function private.grupo_vivo(p_group uuid, p_desde timestamptz, p_hasta timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.expenses e
          where e.group_id = p_group and e.deleted_at is null and e.created_at >= p_desde and e.created_at < p_hasta) >= 3
     and (select count(distinct a.quien) from (
            select e.created_by as quien from public.expenses e
             where e.group_id = p_group and e.created_at >= p_desde and e.created_at < p_hasta
            union all
            select m.user_id from public.expense_approvals d join public.group_members m on m.id = d.member_id
             where d.group_id = p_group and not d.by_silence and d.decided_at >= p_desde and d.decided_at < p_hasta
            union all
            select s.created_by from public.settlements s
             where s.group_id = p_group and s.created_at >= p_desde and s.created_at < p_hasta
          ) a where a.quien is not null) >= 2;
$$;

create or replace function private.grupos_vivos(p_hasta timestamptz default now()) returns jsonb
language sql stable security definer set search_path = '' as $$
  with g as (
    select x.id, x.created_at,
      private.grupo_vivo(x.id, p_hasta - interval '28 days', p_hasta) as ahora,
      private.grupo_vivo(x.id, p_hasta - interval '56 days', p_hasta - interval '28 days') as antes
    from public.groups x where x.created_at < p_hasta
  ),
  nuevos as (
    select (select count(*) from public.expenses e where e.group_id = g.id and e.deleted_at is null
              and e.created_at < g.created_at + interval '7 days') >= 3
       and (select count(*) from public.group_members m where m.group_id = g.id and m.user_id is not null
              and m.joined_at < g.created_at + interval '7 days') >= 2 as activado
    from g where g.created_at >= p_hasta - interval '35 days' and g.created_at < p_hasta - interval '7 days'
  )
  select jsonb_build_object(
    'vivos', (select count(*) from g where ahora),
    'personas_en_vivos', (select count(distinct m.user_id) from g join public.group_members m on m.group_id = g.id
                          where g.ahora and m.left_at is null and m.user_id is not null),
    'vivos_hace_28_dias', (select count(*) from g where antes),
    'siguen_vivos', (select count(*) from g where antes and ahora),
    'nuevos', (select count(*) from nuevos),
    'nuevos_activados', (select count(*) from nuevos where activado));
$$;

revoke execute on function private.recordar_saldos(), private.avisar_mes(),
  private.grupo_vivo(uuid, timestamptz, timestamptz), private.grupos_vivos(timestamptz)
  from public, anon, authenticated;

-- ---------- 4. Catálogo de métricas (copiado de src/lib/analytics/catalog.ts; lo comprueba catalogSql.test.ts) ----------
-- BEGIN CATALOG
create or replace function private.event_catalog() returns jsonb
language sql immutable set search_path = '' as $cat$
select '{"welcome_viewed":{"lang":["es","en"]},"demo_opened":{},"signup_started":{"method":["email","google","apple","passkey"]},"signup_completed":{"method":["email","google","apple","passkey"],"duration":"duration"},"intro_started":{"film":["footage","native"],"replay":"bool"},"intro_completed":{"film":["footage","native"],"replay":"bool"},"intro_skipped":{"film":["footage","native"],"replay":"bool","second":["0","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20"]},"onboarding_answered":{"step":["who","split","start"],"answer":["coparenting","couple","flat","family","trip","friends","other","equal","percent","shares","exact","manual","bank"],"skipped":"bool"},"onboarding_completed":{"template":["coparenting","couple","flat","family","trip","friends","other"],"skipped_all":"bool","duration":"duration"},"group_created":{"template":["coparenting","couple","flat","family","trip","friends","other"],"first":"bool","film":["completed","skipped","none"]},"invite_shared":{"channel":["link","qr","system"],"role":["admin","member","observer"]},"invite_accepted":{"role":["admin","member","observer"]},"expense_created":{"first":"bool","split":["equal","percent","shares","exact"],"payers":["one","many"],"source":["manual","bank","recurring","import"],"from":["group","home","search","activity","shortcut"],"receipt":"bool","duration":"duration"},"expense_decided":{"decision":["accepted","rejected"],"first":"bool"},"settlement_recorded":{"method":["efectivo","bizum","transferencia","tarjeta","otro"],"duration":"duration"},"settlement_confirmed":{},"app_opened":{"theme":["light","dark"]},"export_done":{"format":["csv","pdf"],"duration":"duration"},"account_deleted":{"reason":["not_needed","privacy","price","other","none"]}}'::jsonb
$cat$;
-- END CATALOG
revoke all on function private.event_catalog() from public;

-- ---------- Cuándo ----------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- Los jueves: a tiempo de cerrarlo antes del fin de semana, y nunca de noche.
    perform cron.schedule('easycounts-saldos', '0 9 * * 4', 'select private.recordar_saldos()');
    perform cron.schedule('easycounts-mes', '0 9 1 * *', 'select private.avisar_mes()');
  end if;
end $$;
