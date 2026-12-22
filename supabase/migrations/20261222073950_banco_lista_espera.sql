-- =====================================================================
-- easycounts · Lista de espera del banco conectado.
--
-- El banco real queda fuera del lanzamiento del 30/01. Quien quiera, se apunta para que le
-- avisemos cuando llegue. Solo se guarda quién y cuándo (y su banco si lo dice, opcional).
-- Cada persona ve solo su fila; puede borrarse cuando quiera.
-- =====================================================================

create table public.bank_waitlist (
  user_id uuid primary key references auth.users (id) on delete cascade,
  bank_name text check (bank_name is null or char_length(bank_name) between 2 and 60),
  created_at timestamptz not null default now()
);
alter table public.bank_waitlist enable row level security;
create policy "lista del banco: solo la mía" on public.bank_waitlist
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.bank_waitlist to authenticated;
revoke insert, update, delete on public.bank_waitlist from anon, authenticated;
revoke all on public.bank_waitlist from anon;

create or replace function public.apuntarme_lista_banco(p_bank text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  insert into public.bank_waitlist (user_id, bank_name) values (uid, nullif(btrim(p_bank), ''))
  on conflict (user_id) do update set bank_name = coalesce(excluded.bank_name, public.bank_waitlist.bank_name);
end $$;

create or replace function public.salir_lista_banco()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.bank_waitlist where user_id = private.require_uid();
end $$;

revoke all on function public.apuntarme_lista_banco(text) from public, anon;
revoke all on function public.salir_lista_banco() from public, anon;
grant execute on function public.apuntarme_lista_banco(text) to authenticated;
grant execute on function public.salir_lista_banco() to authenticated;
