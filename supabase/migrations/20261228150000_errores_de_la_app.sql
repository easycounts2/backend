-- Enterarse de que la app falla en producción. Hoy la pantalla de error no avisa a nadie.
--
-- Se guarda un recuento por día: tipo de fallo, pantalla, sitio del código, versión y plataforma. Nunca el
-- mensaje del error (puede llevar un nombre o un importe), ni la cuenta, ni un identificador del dispositivo.
-- Marcha atrás: docs/MARCHA_ATRAS.md.

create table private.app_errors (
  dia date not null,
  tipo text not null,
  pantalla text not null,
  sitio text not null,
  version text not null,
  plataforma text not null,
  veces integer not null default 1,
  ultima timestamptz not null default now(),
  primary key (dia, tipo, pantalla, sitio, version, plataforma)
);
comment on table private.app_errors is 'Fallos al pintar una pantalla, agrupados por día. Sin mensaje ni persona. 90 días';
alter table private.app_errors enable row level security;
revoke all on private.app_errors from public, anon, authenticated;

-- La llama la pantalla de error, solo con la sesión iniciada: sin sesión no se abre otra puerta a la base. Lo que no tiene la forma esperada se guarda como «?»:
-- cualquiera con cuenta puede llamarla, y así no sirve para dejar textos ni datos de nadie en la base.
create or replace function public.registrar_error(p_kind text, p_path text, p_label text, p_version text, p_platform text)
returns void language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
declare
  k text := case when p_kind ~ '^[A-Z][A-Za-z]{0,30}Error$' or p_kind = 'Error' then p_kind else '?' end;
  -- El nombre de la ruta en el código: «/grupos/[id]/gasto». Un identificador real lleva cifras y no pasa.
  pan text := case when length(p_path) <= 80 and p_path ~ '^/([a-z-]+|\[[a-zA-Z]+\])?(/([a-z-]+|\[[a-zA-Z]+\]))*$' then p_path else '?' end;
  s text := case when p_label ~ '^[0-9]{1,7}:[0-9]{1,8}$' then p_label else '?' end;
  v text := case when p_version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){1,3}$' then p_version else '?' end;
  pla text := case when p_platform in ('ios', 'android', 'web') then p_platform else '?' end;
begin
  -- Con 200 líneas en un día ya se sabe que algo va mal. Lo demás se suma en una sola, sin llenar la base.
  if (select count(*) from private.app_errors where dia = current_date) >= 200
     and not exists (select 1 from private.app_errors e where e.dia = current_date and e.tipo = k and e.pantalla = pan
                     and e.sitio = s and e.version = v and e.plataforma = pla) then
    k := '?'; pan := '?'; s := '?'; v := '?'; pla := '?';
  end if;
  insert into private.app_errors as e (dia, tipo, pantalla, sitio, version, plataforma) values (current_date, k, pan, s, v, pla)
  on conflict (dia, tipo, pantalla, sitio, version, plataforma) do update set veces = e.veces + 1, ultima = now();
end;
$$;
revoke execute on function public.registrar_error(text, text, text, text, text) from public, anon;
grant execute on function public.registrar_error(text, text, text, text, text) to authenticated;

-- Como estaba en 20261224075945, y además borra los fallos de más de 90 días.
create or replace function private.limpiar() returns jsonb
language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
declare
  metricas integer; invitaciones integer; invitados integer;
begin
  metricas := private.purgar_eventos();
  delete from private.event_usage where day < current_date - 1;
  delete from private.app_errors where dia < current_date - 90;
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
-- Como estaba en 20261227230000, y además cuenta los fallos de hoy y de ayer.
create or replace function public.salud()
returns jsonb language sql stable security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
  with cola as (
    select count(*) filter (where dead_at is not null) as apartados,
           count(*) filter (where dead_at is null) as pendientes,
           coalesce(extract(epoch from now() - min(created_at) filter (where dead_at is null))::integer, 0) as espera_s
    from private.outbox where done_at is null
  ),
  diaria as (select valor, at from private.estado where clave = 'diaria'),
  den as (select count(*) as pendientes, coalesce(extract(epoch from now() - min(created_at))::integer / 3600, 0) as espera_h
          from private.reports where status = 'recibida'),
  err as (select coalesce(sum(veces), 0) as veces from private.app_errors where dia >= current_date - 1),
  r as (
    select c.*, d.valor as ultima, d.at as ultima_at, (d.at is null or d.at < now() - interval '26 hours') as diaria_parada
    from cola c left join diaria d on true
  )
  select jsonb_build_object(
    'bien', not r.diaria_parada and r.apartados = 0 and r.espera_s < 3600 and coalesce((r.ultima ->> 'fallos')::integer, 0) = 0
      and not exists (select 1 from jsonb_each_text(coalesce(r.ultima -> 'integridad', '{}')) x where x.value <> '0')
      and den.espera_h < 72 and err.veces < 10,
    'cola', jsonb_build_object('pendientes', r.pendientes, 'apartados', r.apartados, 'espera_s', r.espera_s),
    'diaria_parada', r.diaria_parada, 'diaria_at', r.ultima_at, 'diaria', r.ultima,
    'denuncias', jsonb_build_object('pendientes', den.pendientes, 'espera_h', den.espera_h),
    'errores', jsonb_build_object('ultimos_dos_dias', err.veces))
  from r, den, err;
$$;
