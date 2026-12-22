-- =====================================================================
-- easycounts · Monetización: pase de grupo con interruptor y precios configurables.
--
-- · Con el interruptor apagado (por defecto) TODO es gratis para todos: es_premium() = true.
-- · Gratis para siempre: grupos, gastos manuales, invitados, liquidación y resumen básico.
-- · Pase de grupo: lo paga una persona y todo el grupo es Premium (precio por grupo, no por persona).
-- · Prueba de 30 días sin tarjeta al crear tu PRIMER grupo; al acabar vuelve a gratis sin perder datos.
-- · Beta: los grupos creados con la beta abierta tienen 90 días.
-- · Referidos: 30 días por cada grupo activado (≥ 2 personas con cuenta y ≥ 1 gasto aceptado),
--   que quien invitó aplica al grupo que elija.
-- · Las compras (RevenueCat en tiendas, Stripe en web) solo las escribe el servidor (service_role).
-- Nadie pierde datos al caducar: Premium solo abre funciones, nunca guarda nada aparte.
-- =====================================================================

create table public.billing_config (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  monthly_cents integer not null default 499 check (monthly_cents > 0),
  yearly_cents integer not null default 3999 check (yearly_cents > 0),
  currency char(3) not null default 'EUR',
  trial_days integer not null default 30 check (trial_days between 0 and 365),
  beta_open boolean not null default false,
  beta_days integer not null default 90 check (beta_days between 0 and 365),
  referral_days integer not null default 30 check (referral_days between 0 and 365),
  updated_at timestamptz not null default now()
);
insert into public.billing_config default values;
alter table public.billing_config enable row level security;
-- Los precios son públicos (la web y la app los enseñan antes de iniciar sesión).
create policy "precios: públicos" on public.billing_config for select to anon, authenticated using (true);
grant select on public.billing_config to anon, authenticated;
revoke insert, update, delete on public.billing_config from anon, authenticated;

create type public.premium_source as enum ('trial', 'beta', 'referral', 'store', 'stripe', 'gift');

create table public.group_entitlements (
  group_id uuid primary key references public.groups (id) on delete cascade,
  premium_until timestamptz not null,
  source public.premium_source not null,
  paid_by uuid references auth.users (id) on delete set null,
  product text,
  trial_used boolean not null default false,
  updated_at timestamptz not null default now()
);
create index on public.group_entitlements (paid_by);
alter table public.group_entitlements enable row level security;
create policy "pase: lo ven los del grupo" on public.group_entitlements
  for select to authenticated using (private.my_role(group_id) is not null);
grant select on public.group_entitlements to authenticated;
revoke insert, update, delete on public.group_entitlements from anon, authenticated;
revoke all on public.group_entitlements from anon;

create table public.referral_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{6,10}$'),
  credit_days integer not null default 0 check (credit_days >= 0),
  created_at timestamptz not null default now()
);
alter table public.referral_codes enable row level security;
create policy "referidos: solo el mío" on public.referral_codes
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.referral_codes to authenticated;
revoke insert, update, delete on public.referral_codes from anon, authenticated;
revoke all on public.referral_codes from anon;

create table public.referral_redemptions (
  group_id uuid primary key references public.groups (id) on delete cascade,
  referrer uuid not null references auth.users (id) on delete cascade,
  activated_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.referral_redemptions (referrer);
alter table public.referral_redemptions enable row level security;
create policy "referidos: los que traje" on public.referral_redemptions
  for select to authenticated using (referrer = (select auth.uid()));
grant select on public.referral_redemptions to authenticated;
revoke insert, update, delete on public.referral_redemptions from anon, authenticated;
revoke all on public.referral_redemptions from anon;

-- ¿Este grupo tiene Premium ahora? Con el interruptor apagado, siempre sí.
create or replace function public.es_premium(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not (select enabled from public.billing_config)
      or exists (select 1 from public.group_entitlements e where e.group_id = p_group and e.premium_until > now());
$$;
revoke all on function public.es_premium(uuid) from public;
grant execute on function public.es_premium(uuid) to anon, authenticated;

-- Amplía el Premium de un grupo desde ahora o desde que acabe el actual (nunca acorta).
create or replace function private.ampliar_premium(p_group uuid, p_days integer, p_source public.premium_source)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  hasta timestamptz;
begin
  insert into public.group_entitlements (group_id, premium_until, source, trial_used)
  values (p_group, now() + make_interval(days => p_days), p_source, p_source = 'trial')
  on conflict (group_id) do update
    set premium_until = greatest(public.group_entitlements.premium_until, now()) + make_interval(days => p_days),
        source = p_source,
        trial_used = public.group_entitlements.trial_used or p_source = 'trial',
        updated_at = now()
  returning premium_until into hasta;
  return hasta;
end $$;

-- Al crear un grupo: prueba si es el primero de esa persona; beta si está abierta (la mayor de las dos).
create or replace function private.premium_al_crear_grupo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cfg public.billing_config := (select c from public.billing_config c);
  primero boolean := not exists (
    select 1 from public.groups g where g.created_by = new.created_by and g.id <> new.id);
  dias integer := 0;
  fuente public.premium_source;
begin
  if primero and cfg.trial_days > 0 then dias := cfg.trial_days; fuente := 'trial'; end if;
  if cfg.beta_open and cfg.beta_days > dias then dias := cfg.beta_days; fuente := 'beta'; end if;
  if dias > 0 then perform private.ampliar_premium(new.id, dias, fuente); end if;
  return new;
end $$;
create trigger premium_al_crear_grupo after insert on public.groups
  for each row execute function private.premium_al_crear_grupo();

-- Mi código para invitar (se crea la primera vez).
create or replace function public.mi_codigo_referido()
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  c text;
begin
  select code into c from public.referral_codes where user_id = uid;
  if c is not null then return c; end if;
  loop
    c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.referral_codes where code = c);
  end loop;
  insert into public.referral_codes (user_id, code) values (uid, c);
  return c;
end $$;

-- Quien crea un grupo dice con qué código llegó. Solo su dueño, una vez, y no con su propio código.
create or replace function public.canjear_referido(p_group uuid, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  quien uuid;
begin
  if private.my_role(p_group) is distinct from 'owner' then
    raise exception 'Solo quien creó el grupo puede usar un código' using errcode = '42501';
  end if;
  select user_id into quien from public.referral_codes where code = upper(btrim(p_code));
  if quien is null then raise exception 'Código no válido' using errcode = 'P0002'; end if;
  if quien = uid then raise exception 'No puedes usar tu propio código' using errcode = '22023'; end if;
  insert into public.referral_redemptions (group_id, referrer) values (p_group, quien)
  on conflict (group_id) do nothing;
  perform private.revisar_referido(p_group);
end $$;

-- Un grupo referido se activa con ≥ 2 personas con cuenta y ≥ 1 gasto aceptado. Premia una sola vez.
create or replace function private.revisar_referido(p_group uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.referral_redemptions;
begin
  select * into r from public.referral_redemptions where group_id = p_group and activated_at is null for update;
  if r.group_id is null then return; end if;
  if (select count(*) from public.group_members m
      where m.group_id = p_group and m.user_id is not null and m.left_at is null) < 2 then return; end if;
  if not exists (select 1 from public.expenses e
      where e.group_id = p_group and e.status = 'accepted' and e.deleted_at is null) then return; end if;
  update public.referral_redemptions set activated_at = now() where group_id = p_group;
  update public.referral_codes
    set credit_days = credit_days + (select referral_days from public.billing_config)
    where user_id = r.referrer;
end $$;

create or replace function private.referido_por_gasto()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'accepted' and new.deleted_at is null then perform private.revisar_referido(new.group_id); end if;
  return new;
end $$;
create trigger referido_por_gasto after insert or update of status on public.expenses
  for each row execute function private.referido_por_gasto();

-- Quien invitó aplica sus días ganados a un grupo suyo.
create or replace function public.usar_dias_referido(p_group uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  dias integer;
begin
  if private.my_role(p_group) is null then
    raise exception 'No perteneces a este grupo' using errcode = '42501';
  end if;
  select credit_days into dias from public.referral_codes where user_id = uid for update;
  if coalesce(dias, 0) = 0 then raise exception 'No tienes días por usar' using errcode = 'P0002'; end if;
  update public.referral_codes set credit_days = 0 where user_id = uid;
  return private.ampliar_premium(p_group, dias, 'referral');
end $$;

-- Compras confirmadas por el servidor (webhooks de RevenueCat o Stripe con service_role).
create or replace function public.registrar_compra(
  p_group uuid, p_user uuid, p_until timestamptz, p_source public.premium_source, p_product text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_source not in ('store', 'stripe') then raise exception 'Origen no válido' using errcode = '22023'; end if;
  insert into public.group_entitlements (group_id, premium_until, source, paid_by, product)
  values (p_group, p_until, p_source, p_user, p_product)
  on conflict (group_id) do update
    set premium_until = greatest(public.group_entitlements.premium_until, excluded.premium_until),
        source = excluded.source, paid_by = excluded.paid_by, product = excluded.product, updated_at = now();
end $$;

revoke all on function public.mi_codigo_referido() from public, anon;
revoke all on function public.canjear_referido(uuid, text) from public, anon;
revoke all on function public.usar_dias_referido(uuid) from public, anon;
revoke all on function public.registrar_compra(uuid, uuid, timestamptz, public.premium_source, text) from public, anon, authenticated;
grant execute on function public.mi_codigo_referido() to authenticated;
grant execute on function public.canjear_referido(uuid, text) to authenticated;
grant execute on function public.usar_dias_referido(uuid) to authenticated;
revoke all on function private.ampliar_premium(uuid, integer, public.premium_source) from public, anon, authenticated;
revoke all on function private.revisar_referido(uuid) from public, anon, authenticated;
grant execute on function public.registrar_compra(uuid, uuid, timestamptz, public.premium_source, text) to service_role;
