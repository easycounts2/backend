-- =====================================================================
-- easycounts · El banco cuesta dinero cada vez que se consulta: solo con pase o prueba, y con un tope por semana.
--
--   · Pase: vale que lo tenga (o esté de prueba) cualquiera de los grupos de la persona. Con el cobro apagado, todos.
--   · Tope: `weekly_reads` lecturas en 7 días seguidos, contados hacia atrás, no de lunes a domingo. Desconectar y volver
--     a conectar no regala lecturas. Una lectura consulta todas las cuentas elegidas: el proveedor puede cobrar cada una.
--   · Si el banco falla, la lectura se devuelve. El tope de 40 al día sigue contando, y ese no se devuelve.
--   · Quien se queda sin pase sigue pudiendo desconectar y no pierde nada de lo compartido.
--
-- Cambiarlo, sin publicar nada:
--   update private.bank_settings set weekly_reads = 3;
--   update private.bank_settings set needs_pass = false;
-- Se aplica antes de desplegar la función `banco`. Prueba: banco_pase_y_tope_test.sql. Marcha atrás: docs/BANCO_ENLAZAR.md
-- =====================================================================
alter table private.bank_settings
  add column needs_pass boolean not null default true,
  add column weekly_reads integer not null default 1 check (weekly_reads between 1 and 100);

-- Solo la fecha: ni qué banco, ni qué cuentas.
create table private.bank_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default clock_timestamp()
);
create index on private.bank_reads (user_id, at);
alter table private.bank_reads enable row level security;
revoke all on private.bank_reads from public, anon, authenticated;

create or replace function private.banco_con_pase(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not (select needs_pass from private.bank_settings)
      or not (select enabled from public.billing_config)
      or exists (select 1 from public.group_members m
                 where m.user_id = p_user and m.left_at is null and public.es_premium(m.group_id))
$$;

-- La de 20261228170000 más «sin_pase».
create or replace function public.banco_empezar(p_user uuid, p_estado text, p_banco text, p_nombre text, p_destino text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  s private.bank_settings;
begin
  select * into s from private.bank_settings;
  if not s.enabled then return 'apagado'; end if;
  if exists (select 1 from public.profiles p where p.id = p_user and p.must_confirm_age) then return 'sin_permiso'; end if;
  if not private.banco_con_pase(p_user) then return 'sin_pase'; end if;
  if not private.gastar('b:' || p_user, interval '1 hour', 20) then return 'demasiadas'; end if;
  insert into private.bank_pending (user_id, state_hash, provider, bank_id, bank_name, target)
  values (p_user, p_estado, s.provider, p_banco, p_nombre, p_destino)
  on conflict (user_id) do update set state_hash = excluded.state_hash, provider = excluded.provider,
    bank_id = excluded.bank_id, bank_name = excluded.bank_name, target = excluded.target, expires_at = excluded.expires_at;
  return 'bien';
end;
$$;

-- «bien», «sin_pase», «demasiadas» (hoy) o «semana». banco_anotar_lectura bloquea la fila de la conexión: dos lecturas a la
-- vez de la misma persona pasan de una en una y no se cuelan.
create or replace function public.banco_pedir_lectura(p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.banco_con_pase(p_user) then return 'sin_pase'; end if;
  if not public.banco_anotar_lectura(p_user) then return 'demasiadas'; end if;
  delete from private.bank_reads where user_id = p_user and at <= now() - interval '7 days';
  if (select count(*) from private.bank_reads where user_id = p_user)
     >= (select weekly_reads from private.bank_settings) then return 'semana'; end if;
  insert into private.bank_reads (user_id) values (p_user);
  return 'bien';
end;
$$;

-- El banco no ha contestado: esa lectura no cuenta para la semana.
create or replace function public.banco_devolver_lectura(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from private.bank_reads where ctid = (
    select ctid from private.bank_reads where user_id = p_user order by at desc limit 1)
$$;

revoke execute on function private.banco_con_pase(uuid) from public, anon, authenticated;
revoke execute on function public.banco_pedir_lectura(uuid), public.banco_devolver_lectura(uuid) from public, anon, authenticated;
grant execute on function public.banco_pedir_lectura(uuid), public.banco_devolver_lectura(uuid) to service_role;
