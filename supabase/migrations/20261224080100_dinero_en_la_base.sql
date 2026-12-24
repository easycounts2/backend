-- =====================================================================
-- easycounts · El dinero cuadra también en la base de datos (24/12/2026)
--
-- Hasta ahora que un reparto sumara el total lo garantizaba solo guardar_gasto. Un arreglo a mano, una migración o
-- una función nueva con un fallo podían dejar saldos que no suman cero. Ahora lo impide la base, al cerrar cada
-- transacción:
--   1. Lo pagado = lo repartido = el importe del gasto, y siempre mayor que cero. De ahí sale que los saldos de un
--      grupo sumen cero.
--   2. Un gasto que cuenta no tiene a nadie sin decidir ni un rechazo.
--   3. Un pago no cambia de importe, de personas ni de grupo: se anula y se apunta otro.
--   4. Una clave de cliente solo vale para un pago concreto.
--
-- Comprobado en producción el 23/12, solo lectura: ninguna fila incumple estas reglas.
-- Prueba: dinero_en_la_base_test.sql. Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================

alter table public.expenses
  add constraint expenses_positivo check (amount_cents > 0 and group_amount_cents > 0);

create or replace function private.comprobar_gasto()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  eid uuid := coalesce(rec ->> 'expense_id', rec ->> 'id')::uuid;
  e public.expenses;
  pagado bigint;
  repartido bigint;
begin
  -- Se mira cómo queda al final de la transacción, no como iba a mitad.
  select * into e from public.expenses where id = eid;
  if e.id is null then return null; end if;
  select coalesce(sum(amount_cents), 0) into pagado from public.expense_payers where expense_id = eid;
  select coalesce(sum(amount_cents), 0) into repartido from public.expense_shares where expense_id = eid;
  if pagado <> e.group_amount_cents or repartido <> e.group_amount_cents then
    -- Sin ids ni importes: este texto acaba en los registros del servidor.
    raise exception 'El gasto no cuadra: lo pagado y lo repartido tienen que sumar el importe' using errcode = '23514';
  end if;
  if e.status = 'accepted' and exists (
    select 1 from public.expense_approvals a where a.expense_id = eid and a.decision is distinct from 'accepted') then
    raise exception 'Un gasto no puede contar sin que todos lo hayan aceptado' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function private.comprobar_gasto() from public, anon, authenticated;

-- Solo al cambiar lo que importa: borrar una cuenta pone created_by a null y no tiene por qué revisar nada.
-- Hueco conocido: cambiar A MANO solo el importe, sin tocar el reparto. registro_encadenado_test.sql (protegida) lo
-- hace para comprobar que queda constancia, y esa prueba la cambia Sergio, no quien escribe esto. Mientras tanto lo
-- detecta private.salud(). Para cerrarlo: añadir «amount_cents, group_amount_cents» a la lista de abajo.
create constraint trigger t_cuadra after insert or update of status on public.expenses
  deferrable initially deferred for each row execute function private.comprobar_gasto();
create constraint trigger t_cuadra after insert or update or delete on public.expense_payers
  deferrable initially deferred for each row execute function private.comprobar_gasto();
create constraint trigger t_cuadra after insert or update or delete on public.expense_shares
  deferrable initially deferred for each row execute function private.comprobar_gasto();
create constraint trigger t_cuadra after insert or update of decision on public.expense_approvals
  deferrable initially deferred for each row execute function private.comprobar_gasto();

create or replace function private.pago_inmutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.group_id, new.from_member, new.to_member, new.amount_cents)
     is distinct from (old.group_id, old.from_member, old.to_member, old.amount_cents) then
    raise exception 'Un pago no se cambia: se anula y se apunta otro' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function private.pago_inmutable() from public, anon, authenticated;
create trigger t_inmutable before update on public.settlements for each row execute function private.pago_inmutable();

create or replace function public.registrar_liquidacion(p_group uuid, p_from uuid, p_to uuid, p_amount_cents bigint, p_method settlement_method DEFAULT 'otro'::settlement_method, p_settled_on date DEFAULT CURRENT_DATE, p_note text DEFAULT NULL::text, p_client_key uuid DEFAULT NULL::uuid)
returns uuid language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  me uuid;
  debt bigint;
  credit bigint;
  sid uuid;
begin
  if not private.can_write_group(p_group) then
    raise exception 'No puedes registrar pagos en este grupo' using errcode = '42501';
  end if;
  me := private.my_member(p_group);
  if p_from is null or p_to is null or p_from = p_to then
    raise exception 'Elige quién paga y quién cobra' using errcode = '22023';
  end if;
  if me not in (p_from, p_to) and private.my_role(p_group) not in ('owner', 'admin') then
    raise exception 'Solo quien paga, quien cobra o un administrador puede registrar este pago' using errcode = '42501';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  if p_settled_on is null or p_settled_on > current_date + 1 then
    raise exception 'La fecha del pago no puede ser futura' using errcode = '22023';
  end if;

  -- Bloqueo del grupo: dos pagos a la vez (o el mismo pago reenviado) se atienden de uno en uno.
  perform 1 from public.groups where id = p_group for update;

  -- Idempotencia: si este pago ya se registró, se devuelve el mismo asiento. Nunca se cuenta dos veces.
  if p_client_key is not null then
    select s.id into sid from public.settlements s
    where s.created_by = uid and s.client_key = p_client_key and s.group_id = p_group;
    if sid is not null then
      -- La misma clave solo vale para el mismo pago. Devolver otro distinto sería decir «hecho» sin haberlo hecho.
      if not exists (select 1 from public.settlements s where s.id = sid
                     and s.from_member = p_from and s.to_member = p_to and s.amount_cents = p_amount_cents) then
        raise exception 'Ese pago ya se registró con otros datos. Revisa los pagos del grupo antes de repetirlo.'
          using errcode = '22023';
      end if;
      return sid;
    end if;
  end if;

  select -b.net_cents into debt from private.group_balances(p_group) b where b.member_id = p_from;
  select b.net_cents into credit from private.group_balances(p_group) b where b.member_id = p_to;
  if debt is null or credit is null then
    raise exception 'Esa persona no pertenece al grupo' using errcode = '23514';
  end if;
  if p_amount_cents > least(debt, credit) then
    raise exception 'El pago (% céntimos) es mayor que la deuda pendiente (% céntimos)',
      p_amount_cents, greatest(least(debt, credit), 0) using errcode = '22023';
  end if;

  insert into public.settlements (group_id, from_member, to_member, amount_cents, method, settled_on, note,
                                  created_by, client_key)
  values (p_group, p_from, p_to, p_amount_cents, p_method, p_settled_on, nullif(btrim(coalesce(p_note, '')), ''),
          uid, p_client_key)
  returning id into sid;
  return sid;
end;
$$;
