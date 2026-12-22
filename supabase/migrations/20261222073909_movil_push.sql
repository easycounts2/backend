-- =====================================================================
-- easycounts · Móvil: tokens de avisos push por dispositivo.
--
-- Cada dispositivo guarda su token de Expo cuando la persona activa los avisos en Perfil.
-- Nadie los lee por la API (ni su dueño): solo el envío del servidor, que antes de mandar
-- nada pregunta a private.quiere_aviso(). Los invitados sin cuenta no reciben push.
-- Al cerrar sesión o desactivar, el token se borra. Borrar la cuenta los borra en cascada.
-- =====================================================================

create table public.push_tokens (
  token text primary key check (char_length(token) between 10 and 300),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
-- Sin políticas: ninguna lectura ni escritura directa por la API.
revoke all on public.push_tokens from anon, authenticated;

-- Guarda (o renueva) el token de este dispositivo. Si el dispositivo cambia de cuenta, pasa a la nueva.
create or replace function public.guardar_token_push(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  if p_platform not in ('ios', 'android') then
    raise exception 'Plataforma no válida' using errcode = '22023';
  end if;
  insert into public.push_tokens (token, user_id, platform)
  values (btrim(p_token), uid, p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
end $$;

-- Borra el token de este dispositivo (solo si es mío).
create or replace function public.borrar_token_push(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  delete from public.push_tokens where token = btrim(p_token) and user_id = uid;
end $$;

revoke all on function public.guardar_token_push(text, text) from public, anon;
revoke all on function public.borrar_token_push(text) from public, anon;
grant execute on function public.guardar_token_push(text, text) to authenticated;
grant execute on function public.borrar_token_push(text) to authenticated;
