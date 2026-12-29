-- =====================================================================
-- Finanzas personales: lo que entra, lo que sale, lo que se repite, los límites y las metas de UNA persona.
-- No tiene nada que ver con los grupos: ni reparte, ni pide aceptar, ni toca saldos.
-- Las tablas viven en private: la app no las lee ni las escribe a mano, solo con estas funciones, que filtran siempre
-- por quien tiene la sesión. Nadie más las ve, tampoco quien administra un grupo suyo. Al borrar la cuenta se van con ella.
-- Aquí no hay registro de cambios a propósito: no hay otra persona a la que dar cuentas.
-- =====================================================================
create table private.my_fixed (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('gasto', 'ingreso')),
  concept text not null check (char_length(concept) between 1 and 60),
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  category text check (char_length(category) between 1 and 30),
  every text not null check (every in ('semana', 'mes', 'bimestre', 'trimestre', 'ano')),
  -- Las fechas salen de anchor_on (el 31 sigue siendo 31 tras febrero); solo cuentan entre starts_on y ends_on.
  anchor_on date not null check (anchor_on between '2000-01-01' and '2100-12-31'),
  starts_on date not null check (starts_on between '2000-01-01' and '2100-12-31'),
  ends_on date,
  created_at timestamptz not null default now(),
  client_key uuid
);
create index my_fixed_user on private.my_fixed (user_id);
create unique index my_fixed_client_key on private.my_fixed (user_id, client_key) where client_key is not null;

create table private.my_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('gasto', 'ingreso')),
  concept text not null check (char_length(concept) between 1 and 60),
  amount_cents bigint not null check (amount_cents between 0 and 100000000000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  category text check (char_length(category) between 1 and 30),
  on_date date not null check (on_date between '2000-01-01' and '2100-12-31'),
  -- Lo que fue de verdad una vez de un fijo: sustituye a esa vez, no se suma. Cero: ese mes no hubo.
  fixed_id uuid references private.my_fixed (id) on delete cascade,
  fixed_on date,
  created_at timestamptz not null default now(),
  client_key uuid,
  check ((fixed_id is null) = (fixed_on is null)),
  check (amount_cents > 0 or fixed_id is not null)
);
create index my_entries_user on private.my_entries (user_id, on_date);
create unique index my_entries_fixed on private.my_entries (fixed_id, fixed_on) where fixed_id is not null;
create unique index my_entries_client_key on private.my_entries (user_id, client_key) where client_key is not null;

create table private.my_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (char_length(category) between 1 and 30),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  primary key (user_id, category, currency)
);

create table private.my_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  target_cents bigint not null check (target_cents between 1 and 100000000000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  by_date date check (by_date between '2000-01-01' and '2100-12-31'),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  client_key uuid
);
create index my_goals_user on private.my_goals (user_id);
create unique index my_goals_client_key on private.my_goals (user_id, client_key) where client_key is not null;

create table private.my_goal_entries (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references private.my_goals (id) on delete cascade,
  amount_cents bigint not null check (amount_cents <> 0 and abs(amount_cents) <= 100000000000),
  on_date date not null check (on_date between '2000-01-01' and '2100-12-31'),
  created_at timestamptz not null default now(),
  client_key uuid
);
create index my_goal_entries_goal on private.my_goal_entries (goal_id);
create unique index my_goal_entries_client_key on private.my_goal_entries (goal_id, client_key) where client_key is not null;

alter table private.my_fixed enable row level security;
alter table private.my_entries enable row level security;
alter table private.my_limits enable row level security;
alter table private.my_goals enable row level security;
alter table private.my_goal_entries enable row level security;
revoke all on private.my_fixed, private.my_entries, private.my_limits, private.my_goals, private.my_goal_entries
  from public, anon, authenticated;

-- Todo lo de quien pregunta, desde una fecha. Fijos, límites y metas van enteros: hacen falta para cualquier mes.
create or replace function public.mis_finanzas(p_from date default '2000-01-01')
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'concept', e.concept, 'amount_cents', e.amount_cents,
        'currency', e.currency, 'category', e.category, 'on_date', e.on_date, 'fixed_id', e.fixed_id, 'fixed_on', e.fixed_on)
        order by e.on_date desc, e.created_at desc, e.id)
      from private.my_entries e where e.user_id = (select auth.uid()) and (e.on_date >= p_from or e.fixed_on >= p_from)), '[]'),
    'fixed', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'concept', f.concept, 'amount_cents', f.amount_cents,
        'currency', f.currency, 'category', f.category, 'every', f.every, 'anchor_on', f.anchor_on, 'starts_on', f.starts_on,
        'ends_on', f.ends_on) order by f.created_at, f.id)
      from private.my_fixed f where f.user_id = (select auth.uid())), '[]'),
    'limits', coalesce((
      select jsonb_agg(jsonb_build_object('category', l.category, 'currency', l.currency, 'amount_cents', l.amount_cents)
        order by l.category, l.currency)
      from private.my_limits l where l.user_id = (select auth.uid())), '[]'),
    'goals', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'target_cents', g.target_cents, 'currency', g.currency,
        'by_date', g.by_date, 'archived', g.archived_at is not null, 'saved_cents',
        coalesce((select sum(x.amount_cents) from private.my_goal_entries x where x.goal_id = g.id), 0)) order by g.created_at, g.id)
      from private.my_goals g where g.user_id = (select auth.uid())), '[]'),
    'aside', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'goal_id', x.goal_id, 'amount_cents', x.amount_cents, 'on_date', x.on_date)
        order by x.on_date desc, x.created_at desc, x.id)
      from private.my_goal_entries x join private.my_goals g on g.id = x.goal_id
      where g.user_id = (select auth.uid()) and x.on_date >= p_from), '[]'));
$$;

-- Lo común a todo lo que se escribe: texto, importe y divisa.
create or replace function private.revisar_apunte(p_kind text, p_text text, p_max int, p_cents bigint, p_min bigint, p_currency text)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if p_kind is null or p_kind not in ('gasto', 'ingreso') then
    raise exception 'Elige si es un gasto o un ingreso' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_text, ''))) not between 1 and p_max then
    raise exception 'Escribe un nombre de hasta % caracteres', p_max using errcode = '22023';
  end if;
  if p_cents is null or p_cents < p_min or p_cents > 100000000000 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then
    raise exception 'Esa divisa no vale' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.guardar_apunte(
  p_kind text, p_concept text, p_amount_cents bigint, p_date date, p_category text default null, p_currency text default 'EUR',
  p_id uuid default null, p_client_key uuid default null, p_fixed uuid default null, p_fixed_on date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  c text := btrim(coalesce(p_concept, ''));
  eid uuid;
begin
  perform private.revisar_apunte(p_kind, c, 60, p_amount_cents, case when p_fixed is null and p_id is null then 1 else 0 end, p_currency);
  if p_date is null then raise exception 'Falta la fecha' using errcode = '22023'; end if;
  if p_id is not null then
    -- Cero solo vale en una vez de un fijo: ese mes no hubo.
    if p_amount_cents = 0 and exists (select 1 from private.my_entries e where e.id = p_id and e.user_id = uid and e.fixed_id is null) then
      raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
    end if;
    -- Quien corrige una vez de un fijo no la suelta de él: sigue ocupando su sitio.
    update private.my_entries e set kind = p_kind, concept = c, amount_cents = p_amount_cents, on_date = p_date,
           category = p_category, currency = p_currency
     where e.id = p_id and e.user_id = uid returning e.id into eid;
    if eid is null then raise exception 'Ese apunte ya no existe' using errcode = 'P0002'; end if;
    return eid;
  end if;
  if p_fixed is not null then
    if p_fixed_on is null then raise exception 'Falta la fecha' using errcode = '22023'; end if;
    if not exists (select 1 from private.my_fixed f where f.id = p_fixed and f.user_id = uid) then
      raise exception 'Ese apunte ya no existe' using errcode = 'P0002';
    end if;
    insert into private.my_entries (user_id, kind, concept, amount_cents, currency, category, on_date, fixed_id, fixed_on)
    values (uid, p_kind, c, p_amount_cents, p_currency, p_category, p_date, p_fixed, p_fixed_on)
    on conflict (fixed_id, fixed_on) where fixed_id is not null do update
      set concept = excluded.concept, amount_cents = excluded.amount_cents, on_date = excluded.on_date, category = excluded.category
    returning id into eid;
    return eid;
  end if;
  -- El mismo intento repetido devuelve el mismo apunte.
  insert into private.my_entries (user_id, kind, concept, amount_cents, currency, category, on_date, client_key)
  values (uid, p_kind, c, p_amount_cents, p_currency, p_category, p_date, p_client_key)
  on conflict (user_id, client_key) where client_key is not null do nothing returning id into eid;
  if eid is null then
    select e.id into eid from private.my_entries e where e.user_id = uid and e.client_key = p_client_key;
  end if;
  return eid;
end;
$$;

create or replace function public.borrar_apunte(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  delete from private.my_entries e where e.id = p_id and e.user_id = uid;
  if not found then raise exception 'Ese apunte ya no existe' using errcode = 'P0002'; end if;
end;
$$;

-- Cambiar un fijo vale desde p_from: lo de antes se queda como fue. Si ya había empezado, el viejo acaba el día
-- anterior y sigue otro.
create or replace function public.guardar_fijo(
  p_kind text, p_concept text, p_amount_cents bigint, p_every text, p_anchor date, p_from date, p_category text default null,
  p_currency text default 'EUR', p_id uuid default null, p_client_key uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  c text := btrim(coalesce(p_concept, ''));
  old private.my_fixed;
  fid uuid;
begin
  perform private.revisar_apunte(p_kind, c, 60, p_amount_cents, 1, p_currency);
  if p_every is null or p_every not in ('semana', 'mes', 'bimestre', 'trimestre', 'ano') then
    raise exception 'Elige cada cuánto se repite' using errcode = '22023';
  end if;
  if p_anchor is null or p_from is null then raise exception 'Falta la fecha' using errcode = '22023'; end if;
  if p_client_key is not null then
    select f.id into fid from private.my_fixed f where f.user_id = uid and f.client_key = p_client_key;
    if fid is not null then return fid; end if;
  end if;
  if p_id is not null then
    select * into old from private.my_fixed f where f.id = p_id and f.user_id = uid for update;
    if old.id is null then raise exception 'Ese apunte ya no existe' using errcode = 'P0002'; end if;
    if old.starts_on >= p_from then
      update private.my_fixed f set kind = p_kind, concept = c, amount_cents = p_amount_cents, currency = p_currency,
             category = p_category, every = p_every, anchor_on = p_anchor, starts_on = greatest(p_from, p_anchor), ends_on = null
       where f.id = old.id;
      return old.id;
    end if;
    update private.my_fixed f set ends_on = least(coalesce(f.ends_on, p_from - 1), p_from - 1) where f.id = old.id;
  end if;
  insert into private.my_fixed (user_id, kind, concept, amount_cents, currency, category, every, anchor_on, starts_on, client_key)
  values (uid, p_kind, c, p_amount_cents, p_currency, p_category, p_every, p_anchor,
          case when p_id is null then p_anchor else greatest(p_from, p_anchor) end, p_client_key)
  on conflict (user_id, client_key) where client_key is not null do nothing returning id into fid;
  if fid is null then
    select f.id into fid from private.my_fixed f where f.user_id = uid and f.client_key = p_client_key;
  end if;
  if p_id is not null then
    -- Lo ya corregido de aquí en adelante sigue valiendo si las fechas no cambian; si cambian, ya no hay a qué corregir.
    if old.every = p_every and old.anchor_on = p_anchor then
      update private.my_entries e set fixed_id = fid where e.fixed_id = old.id and e.fixed_on >= p_from;
    else
      delete from private.my_entries e where e.fixed_id = old.id and e.fixed_on >= p_from;
    end if;
  end if;
  return fid;
end;
$$;

-- Con fecha, el último día que cuenta; sin ella, vuelve a estar en marcha.
create or replace function public.parar_fijo(p_id uuid, p_until date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  update private.my_fixed f set ends_on = p_until where f.id = p_id and f.user_id = uid;
  if not found then raise exception 'Ese apunte ya no existe' using errcode = 'P0002'; end if;
end;
$$;

-- Lo quita de todos los meses, también de los pasados.
create or replace function public.borrar_fijo(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  delete from private.my_fixed f where f.id = p_id and f.user_id = uid;
  if not found then raise exception 'Ese apunte ya no existe' using errcode = 'P0002'; end if;
end;
$$;

-- Sin importe, se quita.
create or replace function public.guardar_limite(p_category text, p_amount_cents bigint, p_currency text default 'EUR')
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  if p_amount_cents is null then
    delete from private.my_limits l where l.user_id = uid and l.category = p_category and l.currency = p_currency;
    return;
  end if;
  perform private.revisar_apunte('gasto', p_category, 30, p_amount_cents, 1, p_currency);
  insert into private.my_limits (user_id, category, currency, amount_cents) values (uid, p_category, p_currency, p_amount_cents)
  on conflict (user_id, category, currency) do update set amount_cents = excluded.amount_cents;
end;
$$;

create or replace function public.guardar_mi_meta(
  p_name text, p_target_cents bigint, p_by date default null, p_currency text default 'EUR', p_id uuid default null,
  p_client_key uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  n text := btrim(coalesce(p_name, ''));
  gid uuid;
begin
  perform private.revisar_apunte('gasto', n, 40, p_target_cents, 1, p_currency);
  if p_id is not null then
    -- La divisa no cambia: lo apartado ya está en ella.
    update private.my_goals g set name = n, target_cents = p_target_cents, by_date = p_by
     where g.id = p_id and g.user_id = uid and g.archived_at is null returning g.id into gid;
    if gid is null then raise exception 'Esa meta ya no existe' using errcode = 'P0002'; end if;
    return gid;
  end if;
  insert into private.my_goals (user_id, name, target_cents, currency, by_date, client_key)
  values (uid, n, p_target_cents, p_currency, p_by, p_client_key)
  on conflict (user_id, client_key) where client_key is not null do nothing returning id into gid;
  if gid is null then
    select g.id into gid from private.my_goals g where g.user_id = uid and g.client_key = p_client_key;
  end if;
  return gid;
end;
$$;

-- En negativo, saca de lo apartado y nunca más de lo que hay. No mueve dinero: solo lo apunta.
create or replace function public.apartar_en_mi_meta(p_id uuid, p_amount_cents bigint, p_date date, p_client_key uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  gid uuid;
  saved bigint;
begin
  select g.id into gid from private.my_goals g where g.id = p_id and g.user_id = uid and g.archived_at is null for update;
  if gid is null then raise exception 'Esa meta ya no existe' using errcode = 'P0002'; end if;
  if p_amount_cents is null or p_amount_cents = 0 or abs(p_amount_cents) > 100000000000 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  if p_date is null then raise exception 'Falta la fecha' using errcode = '22023'; end if;
  if p_client_key is not null and exists (
    select 1 from private.my_goal_entries x where x.goal_id = gid and x.client_key = p_client_key) then
    return;
  end if;
  select coalesce(sum(x.amount_cents), 0) into saved from private.my_goal_entries x where x.goal_id = gid;
  if saved + p_amount_cents < 0 then
    raise exception 'No puedes quitar más de lo que has puesto' using errcode = '22023';
  end if;
  insert into private.my_goal_entries (goal_id, amount_cents, on_date, client_key) values (gid, p_amount_cents, p_date, p_client_key);
end;
$$;

-- Deja de verse; lo apartado sigue contado en su mes. p_back la recupera.
create or replace function public.quitar_mi_meta(p_id uuid, p_back boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  update private.my_goals g set archived_at = case when p_back then null else now() end where g.id = p_id and g.user_id = uid;
  if not found then raise exception 'Esa meta ya no existe' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function private.revisar_apunte(text, text, int, bigint, bigint, text) from public, anon, authenticated;
revoke execute on function public.mis_finanzas(date) from public, anon;
revoke execute on function public.guardar_apunte(text, text, bigint, date, text, text, uuid, uuid, uuid, date) from public, anon;
revoke execute on function public.borrar_apunte(uuid) from public, anon;
revoke execute on function public.guardar_fijo(text, text, bigint, text, date, date, text, text, uuid, uuid) from public, anon;
revoke execute on function public.parar_fijo(uuid, date) from public, anon;
revoke execute on function public.borrar_fijo(uuid) from public, anon;
revoke execute on function public.guardar_limite(text, bigint, text) from public, anon;
revoke execute on function public.guardar_mi_meta(text, bigint, date, text, uuid, uuid) from public, anon;
revoke execute on function public.apartar_en_mi_meta(uuid, bigint, date, uuid) from public, anon;
revoke execute on function public.quitar_mi_meta(uuid, boolean) from public, anon;
grant execute on function public.mis_finanzas(date) to authenticated;
grant execute on function public.guardar_apunte(text, text, bigint, date, text, text, uuid, uuid, uuid, date) to authenticated;
grant execute on function public.borrar_apunte(uuid) to authenticated;
grant execute on function public.guardar_fijo(text, text, bigint, text, date, date, text, text, uuid, uuid) to authenticated;
grant execute on function public.parar_fijo(uuid, date) to authenticated;
grant execute on function public.borrar_fijo(uuid) to authenticated;
grant execute on function public.guardar_limite(text, bigint, text) to authenticated;
grant execute on function public.guardar_mi_meta(text, bigint, date, text, uuid, uuid) to authenticated;
grant execute on function public.apartar_en_mi_meta(uuid, bigint, date, uuid) to authenticated;
grant execute on function public.quitar_mi_meta(uuid, boolean) to authenticated;
