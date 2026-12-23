-- =====================================================================
-- easycounts · Privacidad y borrado de verdad (24/12/2026)
--
-- Encontrado y reproducido en local el 23/12:
--   1. Quien compartía grupo contigo podía leer por la API si aceptaste publicidad, cuándo aceptaste las condiciones,
--      tu idioma y tu moneda. La app nunca lee el perfil de otra persona: ahora cada cual ve solo el suyo.
--   2. avatar_url admitía cualquier dirección: un perfil podía apuntar a una imagen externa que rastrea a quien la abre.
--   3. Tras borrar la cuenta, tu nombre seguía en audit_log, legible para el grupo. Ya no se guardan nombres ahí.
--   4. Si borrabas la cuenta y no quedaba nadie más, tus grupos, los nombres de tus hijos y tus recibos se quedaban
--      para siempre sin que nadie pudiera verlos ni borrarlos. Ahora se borran; los archivos, por la bandeja de salida.
--   5. Borrar un grupo fallaba siempre: la auditoría apuntaba a un grupo que ya no existía.
--   6. La app tenía permiso de TRUNCATE, TRIGGER y REFERENCES en casi todas las tablas (vienen de serie en Supabase).
--      La API no ofrece esas órdenes, pero TRUNCATE se salta las reglas por fila: se quitan.
--
-- Prueba: privacidad_y_borrado_test.sql. Vuelta atrás: docs/MARCHA_ATRAS.md. Lo borrado no se recupera.
-- =====================================================================

-- ---------- Perfiles: solo el mío ----------
drop policy "ver perfiles" on public.profiles;
create policy "ver mi perfil" on public.profiles for select using (id = (select auth.uid()));
alter table public.profiles add constraint profiles_avatar_propio
  check (avatar_url is null or (avatar_url like id::text || '/%' and avatar_url not like '%..%' and char_length(avatar_url) <= 200));
drop policy if exists "avatar: ver el mío y los de mis grupos" on storage.objects;
create policy "avatar: ver el mío" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------- Permisos de tabla: leer lo que dejan las reglas y nada más ----------
-- Escribir directamente solo se puede en estas columnas: nombre, foto, idioma y moneda del perfil, y ajustes del grupo.
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke select on all tables in schema public from anon;
grant select on public.billing_config to anon;
grant update (display_name, avatar_url, locale, default_currency) on public.profiles to authenticated;
grant update (currency, auto_accept, decision_days, requires_approval, name, kind) on public.groups to authenticated;
-- Lo que se cree a partir de ahora nace cerrado para escribir.
alter default privileges in schema public revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
alter default privileges in schema public revoke select on tables from anon;
-- El historial solo crece, también para la clave del servidor.
revoke update, delete, truncate on public.audit_log, public.ledger_chain from service_role;
revoke execute on function private.premium_al_crear_grupo(), private.referido_por_gasto() from public, anon, authenticated;


-- ---------- La auditoría, sin nombres ----------
create or replace function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  who uuid := (select u.id from auth.users u where u.id = (select auth.uid()));
  gid uuid := coalesce((rec ->> 'group_id')::uuid, case when tg_table_name = 'groups' then (rec ->> 'id')::uuid end);
begin
  -- Se está borrando el grupo entero: su historial se va con él.
  if gid is not null and not exists (select 1 from public.groups where id = gid) then return coalesce(new, old); end if;
  -- Sin nombres de personas: para saber quién es, está la ficha. Así borrar la cuenta borra el nombre de verdad.
  if tg_table_name = 'group_members' then rec := rec - 'display_name'; end if;
  if tg_table_name = 'group_children' then rec := rec - 'name'; end if;
  insert into public.audit_log (group_id, actor, action, entity, entity_id, data)
  values (gid, who, lower(tg_op), tg_table_name, (rec ->> 'id')::uuid, rec);
  return coalesce(new, old);
end;
$$;
update public.audit_log set data = data - 'display_name' where entity = 'group_members' and data ? 'display_name';
update public.audit_log set data = data - 'name' where entity = 'group_children' and data ? 'name';

-- ---------- Borrar un grupo entero ----------
create or replace function private.borrar_grupo(p_group uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Los archivos no se pueden borrar desde SQL: se encargan en la misma transacción.
  perform private.encolar('borrar_archivo', 'borrar:' || o.name, jsonb_build_object('bucket', o.bucket_id, 'path', o.name))
  from storage.objects o where o.bucket_id = 'receipts' and o.name like p_group::text || '/%';
  delete from public.settlements where group_id = p_group;
  delete from public.expenses where group_id = p_group;
  delete from public.audit_log where group_id = p_group;
  delete from public.groups where id = p_group;
end;
$$;

-- Grupos en los que ya no entra nadie con cuenta desde hace p_days días.
create or replace function private.borrar_grupos_sin_nadie(p_days integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  g uuid;
  n integer := 0;
begin
  for g in
    select x.id from public.groups x
    where not exists (select 1 from public.group_members m where m.group_id = x.id and m.user_id is not null and m.left_at is null)
      and coalesce((select max(m.left_at) from public.group_members m where m.group_id = x.id), x.updated_at)
          < now() - make_interval(days => p_days)
  loop
    perform private.borrar_grupo(g);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function private.borrar_grupo(uuid), private.borrar_grupos_sin_nadie(integer) from public, anon, authenticated;

-- ---------- Borrar mi cuenta ----------
create or replace function public.borrar_mi_cuenta()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  r record;
  heir uuid;
  g uuid;
  mis_grupos uuid[];
begin
  for r in select m.id, m.group_id from public.group_members m
           where m.user_id = uid and m.role = 'owner' and m.left_at is null loop
    select m.id into heir from public.group_members m
     where m.group_id = r.group_id and m.user_id is not null and m.user_id <> uid and m.left_at is null
       and m.role in ('admin', 'member')
     -- Antes alguien con cuenta propia que un invitado: un invitado no puede administrar.
     order by (select coalesce((to_jsonb(u) ->> 'is_anonymous')::boolean, false) from auth.users u where u.id = m.user_id),
              (m.role = 'admin') desc, m.joined_at limit 1;
    update public.group_members set role = 'member' where id = r.id;
    if heir is not null then
      update public.group_members set role = 'owner' where id = heir;
    else
      update public.groups set archived_at = coalesce(archived_at, now()) where id = r.group_id;
    end if;
  end loop;
  -- Donde no queda nadie más con cuenta, no hay cuentas de nadie que conservar: se borra entero.
  for g in select m.group_id from public.group_members m where m.user_id = uid and not exists (
    select 1 from public.group_members x where x.group_id = m.group_id and x.user_id <> uid and x.left_at is null) loop
    perform private.borrar_grupo(g);
  end loop;
  mis_grupos := array(select m.group_id from public.group_members m where m.user_id = uid);
  update public.group_members set display_name = 'Cuenta borrada', left_at = coalesce(left_at, now()) where user_id = uid;
  delete from auth.users where id = uid;
  -- Ni el nombre ni el identificador de la cuenta: en el historial queda la ficha, sin saber de quién era.
  update public.audit_log a set data = replace(a.data::text, uid::text, '00000000-0000-0000-0000-000000000000')::jsonb
   where a.group_id = any (mis_grupos) and a.data::text like '%' || uid || '%';
end;
$$;

-- ---------- Tarea diaria ----------
create or replace function private.tareas_diarias()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g record; apuntados integer := 0; plazos integer := 0; fallos integer := 0; limpio jsonb; grupos integer := 0;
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
  begin
    -- 90 días de margen: si todos se fueron por error, da tiempo a pedir que se recupere.
    grupos := private.borrar_grupos_sin_nadie(90);
    delete from private.outbox where done_at < now() - interval '7 days';
  exception when others then
    fallos := fallos + 1;
    raise warning 'Tarea diaria: borrar grupos sin nadie ha fallado: %', sqlerrm;
  end;
  return jsonb_build_object('grupos_borrados', grupos, 'recurrentes', apuntados, 'plazos', plazos, 'limpieza', limpio, 'fallos', fallos);
end;
$$;
