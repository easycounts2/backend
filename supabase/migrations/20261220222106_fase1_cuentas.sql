-- =====================================================================
-- EasyCounts · Fase 1: cuentas, consentimientos RGPD, avatar y borrar cuenta
-- =====================================================================

-- ---------- Perfiles: qué puede cambiar cada persona ----------
-- Los consentimientos no se editan a mano: solo con las funciones de abajo, que ponen la fecha del servidor.
alter table public.profiles add column consent_version text;
alter table public.profiles add column marketing_updated_at timestamptz;

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name, avatar_url, locale, default_currency) on public.profiles to authenticated;
alter table public.profiles add constraint profiles_default_currency_iso check (default_currency ~ '^[A-Z]{3}$');

-- ---------- Registro de consentimientos (prueba ante la AEPD) ----------
create table public.consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('terms', 'privacy', 'marketing')),
  granted boolean not null,
  version text not null,
  source text not null default 'app',
  created_at timestamptz not null default now()
);
create index on public.consent_events (user_id, created_at desc);

alter table public.consent_events enable row level security;
create policy "ver mis consentimientos" on public.consent_events for select using (user_id = (select auth.uid()));
revoke insert, update, delete on public.consent_events from anon, authenticated;

-- Acepta condiciones y privacidad (obligatorio) y elige comunicaciones comerciales (opcional).
create or replace function public.registrar_consentimientos(p_version text, p_marketing boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Hace falta iniciar sesión' using errcode = '42501'; end if;
  if coalesce(trim(p_version), '') = '' then raise exception 'Falta la versión de los textos legales'; end if;

  update public.profiles
     set terms_accepted_at = now(), privacy_accepted_at = now(), consent_version = p_version,
         marketing_opt_in = coalesce(p_marketing, false), marketing_updated_at = now()
   where id = uid;

  insert into public.consent_events (user_id, kind, granted, version) values
    (uid, 'terms', true, p_version),
    (uid, 'privacy', true, p_version),
    (uid, 'marketing', coalesce(p_marketing, false), p_version);
end;
$$;

-- Cambia solo el consentimiento de comunicaciones comerciales (se puede retirar en cualquier momento).
create or replace function public.cambiar_marketing(p_opt_in boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  v text;
begin
  if uid is null then raise exception 'Hace falta iniciar sesión' using errcode = '42501'; end if;
  update public.profiles set marketing_opt_in = p_opt_in, marketing_updated_at = now()
   where id = uid returning consent_version into v;
  insert into public.consent_events (user_id, kind, granted, version) values (uid, 'marketing', p_opt_in, coalesce(v, 'sin-version'));
end;
$$;

-- Al registrarse con email, la app manda los consentimientos en los metadatos: se guardan ya con fecha.
-- Con Apple o Google no llegan, y la app pide aceptarlos en la primera pantalla.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  version text := nullif(meta ->> 'consent_version', '');
  marketing boolean := coalesce((meta ->> 'marketing_opt_in')::boolean, false);
  accepted boolean := coalesce((meta ->> 'terms_accepted')::boolean, false) and version is not null;
begin
  insert into public.profiles (id, display_name, terms_accepted_at, privacy_accepted_at, consent_version,
                               marketing_opt_in, marketing_updated_at)
  values (
    new.id,
    left(coalesce(nullif(trim(meta ->> 'display_name'), ''), nullif(trim(meta ->> 'full_name'), ''),
                  nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Usuario'), 60),
    case when accepted then now() end,
    case when accepted then now() end,
    case when accepted then version end,
    accepted and marketing,
    case when accepted then now() end
  );
  if accepted then
    insert into public.consent_events (user_id, kind, granted, version, source) values
      (new.id, 'terms', true, version, 'registro'),
      (new.id, 'privacy', true, version, 'registro'),
      (new.id, 'marketing', marketing, version, 'registro');
  end if;
  return new;
end;
$$;
revoke execute on function private.handle_new_user() from public, anon, authenticated;

-- ---------- Borrar cuenta (obligatorio en App Store) ----------
-- Los gastos y grupos se conservan para el resto del grupo (y para el rastro legal), sin datos personales:
-- quién los creó pasa a null y el miembro queda con su nombre visible pero sin cuenta.
alter table public.groups alter column created_by drop not null;
alter table public.group_invitations alter column created_by drop not null;
alter table public.expenses alter column created_by drop not null;
alter table public.settlements alter column created_by drop not null;

alter table public.groups drop constraint groups_created_by_fkey,
  add constraint groups_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.group_invitations drop constraint group_invitations_created_by_fkey,
  add constraint group_invitations_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.expenses drop constraint expenses_created_by_fkey,
  add constraint expenses_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.settlements drop constraint settlements_created_by_fkey,
  add constraint settlements_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;

-- Al borrar una cuenta, Postgres pone a null created_by de sus gastos y eso dispara la auditoría.
-- El actor solo se apunta si la cuenta sigue existiendo (si no, rompería la clave ajena).
create or replace function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  who uuid := (select u.id from auth.users u where u.id = (select auth.uid()));
begin
  insert into public.audit_log (group_id, actor, action, entity, entity_id, data)
  values ((rec ->> 'group_id')::uuid, who, lower(tg_op), tg_table_name, (rec ->> 'id')::uuid, rec);
  return coalesce(new, old);
end;
$$;
revoke execute on function private.audit_row() from public, anon, authenticated;

-- La app borra antes la foto de perfil con la API de Storage (Supabase no deja borrar ficheros por SQL).
create or replace function public.borrar_mi_cuenta()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Hace falta iniciar sesión' using errcode = '42501'; end if;
  update public.group_members set display_name = 'Cuenta borrada' where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.registrar_consentimientos(text, boolean) from public, anon;
revoke execute on function public.cambiar_marketing(boolean) from public, anon;
revoke execute on function public.borrar_mi_cuenta() from public, anon;
grant execute on function public.registrar_consentimientos(text, boolean) to authenticated;
grant execute on function public.cambiar_marketing(boolean) to authenticated;
grant execute on function public.borrar_mi_cuenta() to authenticated;

-- ---------- Fotos de perfil (Storage) ----------
-- Bucket privado: cada persona sube en su carpeta (<uid>/...) y solo la ven quienes comparten grupo con ella.
do $$
begin
  if to_regclass('storage.buckets') is null then return; end if; -- CI con Postgres normal: no hay Storage

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do nothing;

  execute $p$
    create policy "avatar: subir el mío" on storage.objects for insert to authenticated
    with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  $p$;
  execute $p$
    create policy "avatar: cambiar el mío" on storage.objects for update to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  $p$;
  execute $p$
    create policy "avatar: borrar el mío" on storage.objects for delete to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  $p$;
  execute $p$
    create policy "avatar: ver el mío y los de mis grupos" on storage.objects for select to authenticated
    using (
      bucket_id = 'avatars' and (
        (storage.foldername(name))[1] = (select auth.uid())::text
        or exists (
          select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
          where a.user_id = (select auth.uid()) and a.left_at is null and b.user_id::text = (storage.foldername(name))[1]
        )
      )
    )
  $p$;
end $$;
