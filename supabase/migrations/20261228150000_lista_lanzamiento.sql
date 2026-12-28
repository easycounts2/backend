-- =====================================================================
-- easycounts · Lista de espera del lanzamiento, para quien todavía no tiene cuenta. CERRADA por defecto.
--
-- Se guarda el correo, el caso (pareja, piso…) y si quiere una plaza de las primeras, sin pagar nada. Nadie lee la lista
-- desde la app ni desde la web: ni la propia fila. Las respuestas no dicen si un correo ya estaba.
--   · Cualquiera puede escribir el correo de otra persona: el primer mensaje tiene que pedir que lo confirme.
--   · Se borra a los 12 meses, o antes con salir_lanzamiento.
--
-- Abrir (lo hace Sergio, con el texto de privacidad revisado):
--   update private.estado set valor = '{"abierta": true}' where clave = 'lista_lanzamiento';
-- Leer:  select * from private.launch_waitlist order by created_at;   (solo desde el panel de Supabase)
-- Prueba: lista_lanzamiento_test.sql. Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================
create table private.launch_waitlist (
  email text primary key check (email = lower(email) and char_length(email) <= 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@.]{2,}$'),
  use_case text not null check (use_case in ('pareja', 'piso', 'coparentalidad', 'otro')),
  wants_place boolean not null default false,
  created_at timestamptz not null default now()
);
alter table private.launch_waitlist enable row level security;
revoke all on private.launch_waitlist from public, anon, authenticated;

insert into private.estado (clave, valor) values ('lista_lanzamiento', '{"abierta": false}') on conflict (clave) do nothing;

create or replace function public.lista_lanzamiento_abierta()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (valor ->> 'abierta')::boolean from private.estado where clave = 'lista_lanzamiento'), false)
$$;

-- p_label = correo, p_category = caso, p_on = quiere plaza. Son los nombres que ya sabe rellenar permisos_cruzados_test.sql.
-- 10 por hora y conexión. Se contesta con una palabra: si se lanzara un error, la cuenta se desharía con él.
create or replace function private.lista_cabe()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  ip text := coalesce(h ->> 'cf-connecting-ip', btrim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)));
begin
  return private.gastar('l:' || ip, interval '1 hour', 10);
end;
$$;

create or replace function public.apuntarme_lanzamiento(p_label text, p_category text default 'otro', p_on boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare
  correo text := lower(btrim(coalesce(p_label, '')));
begin
  if not public.lista_lanzamiento_abierta() then return 'cerrada'; end if;
  if char_length(correo) > 254 or correo !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@.]{2,}$' then return 'correo'; end if;
  if not private.lista_cabe() then return 'demasiadas'; end if;
  insert into private.launch_waitlist (email, use_case, wants_place)
  values (correo, case when p_category in ('pareja', 'piso', 'coparentalidad') then p_category else 'otro' end, coalesce(p_on, false))
  on conflict (email) do update set wants_place = private.launch_waitlist.wants_place or excluded.wants_place;
  return 'bien';
end;
$$;

-- Funciona también con la lista cerrada. No dice si el correo estaba.
create or replace function public.salir_lanzamiento(p_label text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.lista_cabe() then
    delete from private.launch_waitlist where email = lower(btrim(coalesce(p_label, '')));
  end if;
end;
$$;

create or replace function private.purgar_lista_lanzamiento()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from private.launch_waitlist where created_at < now() - interval '12 months';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function private.lista_cabe(), private.purgar_lista_lanzamiento() from public, anon, authenticated;
revoke execute on function public.lista_lanzamiento_abierta(), public.apuntarme_lanzamiento(text, text, boolean),
  public.salir_lanzamiento(text) from public;
grant execute on function public.lista_lanzamiento_abierta(), public.apuntarme_lanzamiento(text, text, boolean),
  public.salir_lanzamiento(text) to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('easycounts-lista', '25 3 * * *', 'select private.purgar_lista_lanzamiento()');
  end if;
end $$;
