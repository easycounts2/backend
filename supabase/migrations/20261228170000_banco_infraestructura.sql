-- =====================================================================
-- easycounts · Infraestructura del banco conectado. APAGADA y sin proveedor.
--
-- Aquí no se guarda ningún movimiento, saldo, IBAN ni cuenta: solo el permiso, cifrado por la función
-- `banco` con una clave que no está en la base. La app no puede leer ni escribir nada de esto;
-- lo único que puede preguntar es si el banco está disponible.
--
-- Encender (lo hace Sergio, con contrato y textos legales listos):
--   update private.bank_settings set provider = '<proveedor>', enabled = true;
-- Apagar, en segundos (desconectar sigue funcionando):
--   update private.bank_settings set enabled = false;
-- Marcha atrás: docs/BANCO_ENLAZAR.md
-- =====================================================================

create table private.bank_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  provider text check (provider ~ '^[a-z0-9_]{2,30}$'),
  constraint encendido_con_proveedor check (not enabled or provider is not null)
);
insert into private.bank_settings default values;

-- Ida y vuelta al banco: una a la vez por persona, de un solo uso.
create table private.bank_pending (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state_hash text not null unique check (char_length(state_hash) = 64),
  provider text not null,
  bank_id text not null check (char_length(bank_id) between 1 and 120),
  bank_name text not null check (char_length(bank_name) between 1 and 120),
  target text not null check (target in ('app', 'web')),
  expires_at timestamptz not null default now() + interval '30 minutes'
);

-- El permiso. `envelope` = sesión del proveedor y cuentas (nombre y 4 últimos), cifradas. `permit` cambia cada vez que
-- se conecta: un móvil con el permiso viejo no lee ni retira el nuevo.
create table private.bank_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  permit uuid not null,
  provider text not null,
  bank_name text not null,
  envelope text not null check (char_length(envelope) between 20 and 20000),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  reads_on date not null default (now() at time zone 'Europe/Madrid')::date,
  reads integer not null default 0
);

alter table private.bank_settings enable row level security;
alter table private.bank_pending enable row level security;
alter table private.bank_connections enable row level security;
revoke all on private.bank_settings, private.bank_pending, private.bank_connections from public, anon, authenticated;

-- ---------- Lo único que ve la app ----------
create or replace function public.banco_disponible()
returns boolean language sql stable security definer set search_path = '' as $$
  select not private.is_anonymous() and (select enabled from private.bank_settings)
$$;

-- ---------- Lo que usa la función `banco` (solo service_role) ----------
create or replace function public.banco_ajustes()
returns table (encendido boolean, proveedor text)
language sql stable security definer set search_path = '' as $$
  select enabled, provider from private.bank_settings
$$;

-- «bien», «apagado» (se mira otra vez, por si se apaga entre medias), «demasiadas» (cada ida cuesta una llamada al banco)
-- o «sin_permiso»: la función `banco` no pasa por la puerta única, así que la edad se comprueba también aquí.
create or replace function public.banco_empezar(p_user uuid, p_estado text, p_banco text, p_nombre text, p_destino text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  s private.bank_settings;
begin
  select * into s from private.bank_settings;
  if not s.enabled then return 'apagado'; end if;
  if exists (select 1 from public.profiles p where p.id = p_user and p.must_confirm_age) then return 'sin_permiso'; end if;
  if not private.gastar('b:' || p_user, interval '1 hour', 20) then return 'demasiadas'; end if;
  insert into private.bank_pending (user_id, state_hash, provider, bank_id, bank_name, target)
  values (p_user, p_estado, s.provider, p_banco, p_nombre, p_destino)
  on conflict (user_id) do update set state_hash = excluded.state_hash, provider = excluded.provider,
    bank_id = excluded.bank_id, bank_name = excluded.bank_name, target = excluded.target, expires_at = excluded.expires_at;
  return 'bien';
end;
$$;

-- A dónde vuelve el navegador. No gasta el permiso: eso lo hace la persona con su sesión.
create or replace function public.banco_destino(p_estado text)
returns text language sql stable security definer set search_path = '' as $$
  select target from private.bank_pending where state_hash = p_estado and expires_at > now()
$$;

-- Un solo uso, y solo para quien lo empezó: el enlace de otra persona no conecta su banco a mi cuenta.
create or replace function public.banco_canjear(p_user uuid, p_estado text)
returns table (proveedor text, banco text, nombre text)
language sql security definer set search_path = '' as $$
  delete from private.bank_pending
  where user_id = p_user and state_hash = p_estado and expires_at > now()
  returning provider, bank_id, bank_name
$$;

create or replace function public.banco_guardar(p_user uuid, p_permiso uuid, p_proveedor text, p_nombre text, p_sobre text, p_caduca timestamptz)
returns void language sql security definer set search_path = '' as $$
  insert into private.bank_connections (user_id, permit, provider, bank_name, envelope, expires_at)
  values (p_user, p_permiso, p_proveedor, p_nombre, p_sobre, p_caduca)
  on conflict (user_id) do update set permit = excluded.permit, provider = excluded.provider, bank_name = excluded.bank_name,
    envelope = excluded.envelope, expires_at = excluded.expires_at, created_at = now()
$$;

create or replace function public.banco_leer(p_user uuid)
returns table (permiso uuid, proveedor text, nombre text, sobre text, caduca timestamptz)
language sql stable security definer set search_path = '' as $$
  select permit, provider, bank_name, envelope, expires_at from private.bank_connections where user_id = p_user
$$;

-- Una lectura más hoy, si cabe. Cuenta y comprueba en la misma orden: dos a la vez no se cuelan.
create or replace function public.banco_anotar_lectura(p_user uuid, p_max integer default 40)
returns boolean language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
begin
  update private.bank_connections
     set reads = case when reads_on = current_date then reads + 1 else 1 end, reads_on = current_date
   where user_id = p_user and (reads_on <> current_date or reads < p_max);
  return found;
end;
$$;

-- Solo ese permiso: si entre medias se ha conectado otro, el nuevo se queda.
create or replace function public.banco_borrar(p_user uuid, p_permiso uuid)
returns void language sql security definer set search_path = '' as $$
  delete from private.bank_connections where user_id = p_user and permit = p_permiso
$$;

revoke execute on function public.banco_disponible() from public, anon;
grant execute on function public.banco_disponible() to authenticated;
revoke execute on function public.banco_ajustes(), public.banco_empezar(uuid, text, text, text, text),
  public.banco_destino(text), public.banco_canjear(uuid, text),
  public.banco_guardar(uuid, uuid, text, text, text, timestamptz), public.banco_leer(uuid),
  public.banco_anotar_lectura(uuid, integer), public.banco_borrar(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.banco_ajustes(), public.banco_empezar(uuid, text, text, text, text),
  public.banco_destino(text), public.banco_canjear(uuid, text),
  public.banco_guardar(uuid, uuid, text, text, text, timestamptz), public.banco_leer(uuid),
  public.banco_anotar_lectura(uuid, integer), public.banco_borrar(uuid, uuid)
  to service_role;
