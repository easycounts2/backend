-- =====================================================================
-- easycounts · Modo «sin mensajes» de un grupo, para cuando no conviene hablar con la otra persona.
--
-- Mientras está activo, ningún texto libre pasa de una persona a otra al decidir: los motivos, preguntas y
-- respuestas salen de una lista neutra, y no se admiten notas en gastos, pagos ni preaprobaciones.
-- El concepto del gasto sigue siendo libre: sin él no se sabe qué es.
--
-- Lo activa cualquiera que participe. Solo lo quita quien lo activó. Quién fue no se enseña a nadie ni
-- queda en la auditoría que ve el grupo (en un grupo de dos la otra persona puede deducirlo, y la app lo dice).
-- La app NO guarda si alguien ha contado que hay violencia: aquí solo está el ajuste.
-- =====================================================================

create table public.group_safety (
  group_id uuid primary key references public.groups (id) on delete cascade,
  no_messages boolean not null default false
);
alter table public.group_safety enable row level security;
create policy "ver modo sin mensajes" on public.group_safety for select using (private.is_group_member(group_id));
revoke all on public.group_safety from anon, authenticated;
grant select on public.group_safety to authenticated;

create table private.group_safety_owner (
  group_id uuid primary key references public.groups (id) on delete cascade,
  member_id uuid references public.group_members (id) on delete set null
);
create index group_safety_owner_member_idx on private.group_safety_owner (member_id);
revoke all on private.group_safety_owner from public, anon, authenticated;
-- Sin políticas: solo la leen y escriben las funciones de este archivo.
alter table private.group_safety_owner enable row level security;

create or replace function private.no_messages(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select s.no_messages from public.group_safety s where s.group_id = p_group), false);
$$;
revoke execute on function private.no_messages(uuid) from public, anon, authenticated;

create or replace function public.cambiar_sin_mensajes(p_group uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  me uuid := private.my_member(p_group);
  who uuid;
begin
  if me is null or private.my_role(p_group) = 'observer' then
    raise exception 'No puedes cambiar esto en este grupo' using errcode = '42501';
  end if;
  perform 1 from public.groups where id = p_group for update;
  if private.no_messages(p_group) = coalesce(p_on, false) then return; end if;
  if p_on then
    insert into public.group_safety (group_id, no_messages) values (p_group, true)
      on conflict (group_id) do update set no_messages = true;
    insert into private.group_safety_owner (group_id, member_id) values (p_group, me)
      on conflict (group_id) do update set member_id = excluded.member_id;
  else
    select o.member_id into who from private.group_safety_owner o where o.group_id = p_group;
    if who is distinct from me then
      raise exception 'Este modo solo lo puede quitar quien lo activó' using errcode = '42501';
    end if;
    update public.group_safety set no_messages = false where group_id = p_group;
    delete from private.group_safety_owner where group_id = p_group;
  end if;
end;
$$;
revoke execute on function public.cambiar_sin_mensajes(uuid, boolean) from public, anon;
grant execute on function public.cambiar_sin_mensajes(uuid, boolean) to authenticated;

-- Las mismas frases que src/features/safety/phrases.ts (lo comprueba una prueba de la app).
create or replace function private.neutral_phrases()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'No estaba acordado', 'El importe no es correcto', 'Falta el recibo', 'Ya está pagado',
    'No me corresponde', 'Está repetido', 'Apuntado por error',
    '¿Puedes añadir el recibo?', '¿De qué fecha es?', '¿A qué corresponde?',
    'Recibo añadido', 'Datos corregidos', 'Los datos son correctos',
    'It was not agreed', 'The amount is not correct', 'The receipt is missing', 'It is already paid',
    'It is not mine to pay', 'It is a duplicate', 'Added by mistake',
    'Can you add the receipt?', 'What date is it from?', 'What is it for?',
    'Receipt added', 'Details corrected', 'The details are correct'
  ]::text[];
$$;
revoke execute on function private.neutral_phrases() from public, anon, authenticated;

create or replace function private.guard_no_messages()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n jsonb := to_jsonb(new);
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  gid uuid := coalesce((n ->> 'group_id')::uuid, (select e.group_id from public.expenses e where e.id = (n ->> 'expense_id')::uuid));
  col text;
begin
  if not private.no_messages(gid) then return new; end if;
  -- Lo que escribe easycounts (plazos, disputa retirada) no es un mensaje de nadie.
  if tg_table_name = 'expense_messages' and n ->> 'kind' in ('system', 'withdrawn') then return new; end if;
  foreach col in array array['note', 'body', 'reason', 'deleted_reason', 'void_reason', 'decision_reason'] loop
    if n ->> col is not null and n ->> col is distinct from o ->> col
       and (col = 'note' or not (n ->> col = any (private.neutral_phrases()))) then
      raise exception 'Este grupo funciona sin mensajes: elige un motivo de la lista y no añadas notas'
        using errcode = '22023';
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function private.guard_no_messages() from public, anon, authenticated;
do $$
declare tb text;
begin
  foreach tb in array array['expenses', 'expense_approvals', 'expense_messages', 'settlements', 'expense_preapprovals'] loop
    execute format('create trigger t_no_messages before insert or update on public.%I
      for each row execute function private.guard_no_messages()', tb);
  end loop;
end $$;
