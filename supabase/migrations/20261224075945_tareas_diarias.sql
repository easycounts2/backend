-- =====================================================================
-- easycounts · Tareas diarias, limpieza, límite de métricas y hora de España.
--
-- 1. Los recurrentes, los plazos y el silencio pactado avanzaban solo al abrir el grupo. Ahora también cada
--    noche, con pg_cron, donde esté disponible (en Supabase, sí; en las pruebas locales, no).
-- 2. Limpieza diaria: métricas de más de 13 meses, invitaciones caducadas o anuladas hace más de 90 días e
--    invitados sin cuenta que hace más de 90 días que no entran y no están en ningún grupo.
--    Nada que forme parte de un grupo: ni gastos, ni pagos, ni historial.
-- 3. Métricas: como mucho 500 eventos al día por instalación y 20.000 en total. La función es pública.
-- 4. «Hoy» es el día de España, no el de Londres sin horario de verano: un gasto apuntado a las 00:30 ya no se
--    rechaza por futuro, y un informe hecho a esa hora lleva la fecha correcta.
--
-- Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================

-- ---------- Límite de métricas ----------
create table private.event_usage (
  day date not null,
  install uuid not null,
  n integer not null,
  primary key (day, install)
);
alter table private.event_usage enable row level security;
revoke all on private.event_usage from public, anon, authenticated;

-- Suma uno y dice si cabe. Pasado el tope no escribe más: insistir no ocupa sitio.
create or replace function private.count_event(p_install uuid, p_max integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.event_usage u
             where u.day = current_date and u.install = p_install and u.n >= p_max) then
    return false;
  end if;
  insert into private.event_usage as u (day, install, n) values (current_date, p_install, 1)
  on conflict (day, install) do update set n = u.n + 1;
  return true;
end;
$$;
revoke execute on function private.count_event(uuid, integer) from public, anon, authenticated;

create or replace function public.registrar_eventos(p_events jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb;
  n integer := 0;
  v_install uuid;
  v_at timestamptz;
begin
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    return 0;
  end if;
  if jsonb_array_length(p_events) > 50 then
    raise exception 'Demasiados eventos en un envío' using errcode = '22023';
  end if;
  for e in select value from jsonb_array_elements(p_events) loop
    continue when jsonb_typeof(e) <> 'object';
    continue when not (private.event_catalog() ? coalesce(e ->> 'name', ''));
    begin
      v_install := (e ->> 'install')::uuid;
    exception when others then
      continue;
    end;
    continue when v_install is null;
    begin
      v_at := (e ->> 'at')::timestamptz;
    exception when others then
      v_at := null;
    end;
    if v_at is null or v_at < now() - interval '7 days' or v_at > now() + interval '7 days' then
      v_at := now();
    end if;
    -- Tope diario: por instalación y en total. Lo que pasa del tope se descarta sin error.
    continue when not private.count_event('00000000-0000-0000-0000-000000000000', 20000)
               or not private.count_event(v_install, 500);
    insert into public.product_events (name, props, install, occurred_at)
    values (e ->> 'name', private.clean_event_props(e ->> 'name', e -> 'props'), v_install, v_at);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------- Plazos ----------
-- Lo mismo que hacía revisar_plazos, sin mirar quién llama: lo usan la app (con permiso) y la tarea diaria.
create or replace function private.revisar_plazos_de(p_group uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  g public.groups;
  x record;
  n integer := 0;
begin
  select * into g from public.groups where id = p_group;

  for x in
    select e.id, m.id as creator from public.expenses e
    left join public.group_members m on m.group_id = e.group_id and m.user_id = e.created_by
    where e.group_id = p_group and e.deleted_at is null and e.status = 'accepted'
      and e.approval_mode = 'urgent' and e.receipt_path is null and e.doc_due < current_date
    for update of e
  loop
    perform private.ask_participants(x.id, x.creator);
    update public.expenses set approval_mode = 'ask', doc_due = null,
      status = private.status_from_approvals(x.id),
      decide_by = now() + make_interval(days => g.decision_days)
    where id = x.id;
    insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
    values (x.id, p_group, null, 'system', 'Venció el plazo para adjuntar el recibo: ahora pide permiso.');
    n := n + 1;
  end loop;

  if private.silence_active(p_group) then
    for x in
      select e.id from public.expenses e
      where e.group_id = p_group and e.deleted_at is null and e.status = 'pending'
        and e.decide_by is not null and e.decide_by < now()
        and not exists (select 1 from public.expense_approvals a
                        where a.expense_id = e.id and a.decision in ('rejected', 'info'))
      for update of e
    loop
      update public.expense_approvals set decision = 'accepted', decided_at = now(), by_silence = true
       where expense_id = x.id and decision is null;
      update public.expenses set status = private.status_from_approvals(x.id), decide_by = null where id = x.id;
      insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
      values (x.id, p_group, null, 'system', 'Aceptado por silencio pactado al vencer el plazo.');
      n := n + 1;
    end loop;
  end if;
  return n;
end;
$$;
revoke execute on function private.revisar_plazos_de(uuid) from public, anon, authenticated;

create or replace function public.revisar_plazos(p_group uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_uid();
  if not private.is_group_member(p_group) then
    raise exception 'Ese grupo no existe' using errcode = 'P0002';
  end if;
  return private.revisar_plazos_de(p_group);
end;
$$;

-- ---------- Limpieza ----------
create or replace function private.limpiar() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  metricas integer; invitaciones integer; invitados integer;
begin
  metricas := private.purgar_eventos();
  delete from private.event_usage where day < current_date - 1;
  delete from public.group_invitations i
  where least(i.expires_at, coalesce(i.revoked_at, i.expires_at)) < now() - interval '90 days'
    and not exists (select 1 from public.group_join_requests r where r.invitation_id = i.id and r.status = 'pending');
  get diagnostics invitaciones = row_count;
  delete from auth.users u
  where u.is_anonymous and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '90 days'
    and not exists (select 1 from auth.sessions s
                    where s.user_id = u.id and coalesce(s.refreshed_at, s.updated_at, s.created_at) > now() - interval '90 days')
    and not exists (select 1 from public.group_members m where m.user_id = u.id)
    and not exists (select 1 from public.group_join_requests r where r.user_id = u.id and r.status = 'pending');
  get diagnostics invitados = row_count;
  return jsonb_build_object('metricas', metricas, 'invitaciones', invitaciones, 'invitados', invitados);
end;
$$;
revoke execute on function private.limpiar() from public, anon, authenticated;

-- ---------- Tarea diaria ----------
-- Un grupo que falla no para a los demás: se anota y se sigue.
create or replace function private.tareas_diarias() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g record; apuntados integer := 0; plazos integer := 0; fallos integer := 0; limpio jsonb;
begin
  for g in select id from public.groups where archived_at is null order by id loop
    begin
      apuntados := apuntados + private.generar_recurrentes_de(g.id);
      plazos := plazos + private.revisar_plazos_de(g.id);
    exception when others then
      fallos := fallos + 1;
      raise warning 'Tarea diaria: el grupo % ha fallado: %', g.id, sqlerrm;
    end;
  end loop;
  begin
    limpio := private.limpiar();
  exception when others then
    fallos := fallos + 1;
    raise warning 'Tarea diaria: la limpieza ha fallado: %', sqlerrm;
  end;
  return jsonb_build_object('recurrentes', apuntados, 'plazos', plazos, 'limpieza', limpio, 'fallos', fallos);
end;
$$;
revoke execute on function private.tareas_diarias() from public, anon, authenticated;

-- ---------- El día de España ----------
-- `current_date` depende de la zona de cada función. OJO: `create or replace` quita este ajuste, así que quien
-- cambie una de estas funciones tiene que volver a ponerlo; `tareas_diarias_test.sql` lo comprueba.
-- refresh_approvals no lo lleva: solo cuenta días hacia delante para pedir un recibo, y una hora no cambia nada.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.proname <> 'refresh_approvals'
             and p.prosrc ~* '\mcurrent_date\M|now\(\)::date' loop
    execute format('alter function %s set timezone = %L', f.firma, 'Europe/Madrid');
  end loop;
end $$;

-- A las 03:15 UTC: de madrugada en España todo el año.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('easycounts-diarias', '15 3 * * *', 'select private.tareas_diarias()');
  end if;
end $$;
