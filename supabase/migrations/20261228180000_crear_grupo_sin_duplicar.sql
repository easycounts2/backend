-- Crear un grupo con clave de cliente: si se pierde la respuesta y se reintenta, sale el mismo grupo y no otro.
-- La clave vive aparte y no en public.groups: allí la leerían los miembros y acabaría en el registro del grupo.
--
-- Compatible: `p_client_key` es opcional, así que los móviles con la versión anterior siguen igual. Se aplica antes de
-- publicar la web que la manda.
-- Marcha atrás (primero la web anterior): borrar la función de cinco parámetros, volver a crear la de cuatro
-- (20261221090000_fase2_grupos.sql) con sus permisos y borrar private.group_creations. No toca ningún grupo.

create table private.group_creations (
  created_by uuid not null references auth.users (id) on delete cascade,
  client_key uuid not null,
  group_id uuid not null references public.groups (id) on delete cascade,
  -- Cómo dejó el grupo el último envío. Si ya no coincide, alguien lo ha cambiado en Ajustes y eso manda.
  revision text not null,
  primary key (created_by, client_key)
);
create index group_creations_group_idx on private.group_creations (group_id);
alter table private.group_creations enable row level security;
revoke all on private.group_creations from public, anon, authenticated;

-- Fuera la de cuatro parámetros: con las dos, una llamada sin clave valdría para ambas y fallaría.
drop function public.crear_grupo(text, public.group_kind, text, boolean);
create function public.crear_grupo(
  p_name text, p_kind public.group_kind default 'otro', p_currency text default 'EUR',
  p_requires_approval boolean default null, p_client_key uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  gid uuid;
  v_revision text;
  v_name text := left(trim(p_name), 60);
  v_kind public.group_kind := coalesce(p_kind, 'otro');
  v_currency text := upper(coalesce(p_currency, 'EUR'));
  v_approval boolean := coalesce(p_requires_approval, p_kind = 'coparentalidad', false);
begin
  if coalesce(v_name, '') = '' then raise exception 'El grupo necesita un nombre' using errcode = '22023'; end if;
  if p_client_key is not null then
    -- Dos envíos a la vez con la misma clave van de uno en uno: el segundo encuentra el grupo ya creado.
    perform pg_advisory_xact_lock(hashtextextended(uid::text || p_client_key::text, 0));
    select c.group_id, c.revision into gid, v_revision from private.group_creations c where c.created_by = uid and c.client_key = p_client_key;
    if gid is not null then
      -- Vale lo último que se escribió, pero solo mientras nadie lo haya cambiado, ni entrado, ni haya gastos.
      update public.groups g
      set name = v_name, kind = v_kind, currency = v_currency, requires_approval = v_approval
      where g.id = gid and g.archived_at is null
        and concat_ws('|', g.name, g.kind, g.currency, g.requires_approval) = v_revision
        and (g.name, g.kind, g.currency, g.requires_approval) is distinct from (v_name, v_kind, v_currency, v_approval)
        and exists (select 1 from public.group_members m where m.group_id = gid and m.user_id = uid and m.role = 'owner')
        and (select count(*) from public.group_members m where m.group_id = gid) = 1
        and not exists (select 1 from public.expenses e where e.group_id = gid);
      if found then
        update private.group_creations c set revision = concat_ws('|', v_name, v_kind, v_currency, v_approval)
        where c.created_by = uid and c.client_key = p_client_key;
      end if;
      return gid;
    end if;
  end if;
  insert into public.groups (name, kind, currency, requires_approval, created_by)
  values (v_name, v_kind, v_currency, v_approval, uid)
  returning id into gid;
  if p_client_key is not null then
    insert into private.group_creations (created_by, client_key, group_id, revision)
    values (uid, p_client_key, gid, concat_ws('|', v_name, v_kind, v_currency, v_approval));
  end if;
  return gid;
end;
$$;
revoke execute on function public.crear_grupo(text, public.group_kind, text, boolean, uuid) from public, anon;
grant execute on function public.crear_grupo(text, public.group_kind, text, boolean, uuid) to authenticated;
