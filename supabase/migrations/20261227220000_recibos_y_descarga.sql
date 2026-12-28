-- =====================================================================
-- easycounts · Recibos que se pueden borrar y descarga completa (plan aprobado por Sergio el 27/12/2026)
--
-- 1. RECIBOS. Quien subió un recibo puede borrarlo siempre: también cuando otra persona ya ha decidido, cuando lo cambió
--    por otro o cuando ha dejado el grupo. El gasto sigue como estaba, el historial dice quién lo borró y cuándo, y
--    quien lo aceptó puede ponerlo en disputa. Antes solo se podía hasta que otra persona decidía.
--    Va por una función nueva, borrar_recibo. quitar_recibo no cambia: la siguen usando los móviles con la versión
--    anterior y quien administra, y cambiar un recibo aceptado sigue sin hacer desaparecer el primero por sorpresa.
-- 2. DESCARGA. «Descargar mis datos» no llegaba a los dispositivos con avisos ni a los grupos ya dejados, porque las
--    reglas de lectura los cierran. mis_otros_datos devuelve solo la parte propia: ni nombres ni partes de los demás.
--
-- No necesita interruptor: la web anterior no llama a nada de esto. Prueba: recibos_y_descarga_test.sql.
-- =====================================================================

-- ---------- Borrar un recibo ----------
-- Los archivos no se pueden borrar desde SQL. Aquí queda pedido, y eso es lo que abre la política de borrado.
create table private.receipt_removals (
  path text primary key,
  asked_at timestamptz not null default now()
);
alter table private.receipt_removals enable row level security;
revoke all on private.receipt_removals from public, anon, authenticated;

create or replace function private.receipt_asked(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.receipt_removals r where r.path = p_name);
$$;
revoke execute on function private.receipt_asked(text) from public, anon;
grant execute on function private.receipt_asked(text) to authenticated;

-- Lo mío lo veo y lo borro aunque ya no esté en el grupo.
create policy "recibos: ver los que subí" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and owner = (select auth.uid()));
create policy "recibos: borrar el mío si lo he pedido" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and owner = (select auth.uid()) and private.receipt_asked(name));

-- Marca como pedido un recibo mío y, si el gasto lo está enseñando, se lo quita y lo deja escrito.
create or replace function private.pedir_borrado(p_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  e public.expenses;
begin
  select * into e from public.expenses where id = private.uuid_or_null((storage.foldername(p_path))[2]) for update;
  insert into private.receipt_removals (path) values (p_path) on conflict (path) do nothing;
  if e.receipt_path = p_path then
    update public.expenses set receipt_path = null where id = e.id;
    insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
    values (e.id, e.group_id, (select m.id from public.group_members m where m.group_id = e.group_id and m.user_id = uid limit 1),
            'system', 'Ha borrado el recibo que subió.');
  end if;
end;
$$;
revoke execute on function private.pedir_borrado(text) from public, anon, authenticated;

create or replace function public.borrar_recibo(p_expense uuid, p_path text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  if p_expense is distinct from private.uuid_or_null((storage.foldername(p_path))[2])
     or not exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = p_path and o.owner = uid) then
    raise exception 'Solo puede borrar un recibo quien lo subió' using errcode = '42501';
  end if;
  perform private.pedir_borrado(p_path);
  return p_path;
end;
$$;

-- Todos los míos de una vez, antes de borrar la cuenta. Devuelve las rutas para que la app borre los archivos.
create or replace function public.borrar_mis_recibos()
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  p text;
  rutas text[] := array(select o.name from storage.objects o where o.bucket_id = 'receipts' and o.owner = uid order by o.name);
begin
  foreach p in array rutas loop
    perform private.pedir_borrado(p);
  end loop;
  return rutas;
end;
$$;

-- Los que subí yo: de un gasto, o todos. `current`: es el que enseña el gasto ahora.
create or replace function public.mis_recibos(p_expense uuid default null)
returns table (path text, expense_id uuid, group_id uuid, current boolean, bytes bigint, uploaded_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.name, x.expense, x.grp, coalesce(e.receipt_path = o.name, false),
         -- to_jsonb: el almacén de las pruebas no tiene la columna metadata.
         nullif(to_jsonb(o) -> 'metadata' ->> 'size', '')::bigint, o.created_at
  from storage.objects o
  cross join lateral (select private.uuid_or_null((storage.foldername(o.name))[2]) as expense,
                             private.uuid_or_null((storage.foldername(o.name))[1]) as grp) x
  left join public.expenses e on e.id = x.expense
  where o.bucket_id = 'receipts' and o.owner = (select auth.uid()) and (p_expense is null or x.expense = p_expense)
  order by o.created_at desc, o.name;
$$;

-- ---------- Lo que faltaba en la descarga ----------
create or replace function public.mis_otros_datos()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  return jsonb_build_object(
    -- El identificador completo del móvil serviría para mandarle avisos: van solo sus últimas letras.
    'devices', coalesce((select jsonb_agg(jsonb_build_object('platform', t.platform, 'token_ending', right(rtrim(t.token, ']'), 4),
        'created_at', t.created_at, 'last_seen_at', t.last_seen_at) order by t.created_at)
      from public.push_tokens t where t.user_id = uid), '[]'),
    'groups_i_left', coalesce((select jsonb_agg(jsonb_build_object(
        'group', jsonb_build_object('id', g.id, 'name', g.name, 'kind', g.kind, 'currency', g.currency),
        'membership', to_jsonb(m),
        'expenses', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'description', e.description,
              'amount_cents', e.amount_cents, 'currency', e.currency, 'category', e.category, 'spent_at', e.spent_at,
              'status', e.status, 'note', e.note, 'created_by_me', e.created_by is not distinct from uid, 'created_at', e.created_at,
              'deleted_at', e.deleted_at,
              'i_paid_cents', coalesce((select sum(p.amount_cents) from public.expense_payers p where p.expense_id = e.id and p.member_id = m.id), 0),
              'my_share_cents', coalesce((select sum(s.amount_cents) from public.expense_shares s where s.expense_id = e.id and s.member_id = m.id), 0))
            order by e.spent_at, e.id)
          from public.expenses e where e.group_id = g.id and (e.created_by = uid
            or exists (select 1 from public.expense_payers p where p.expense_id = e.id and p.member_id = m.id and p.amount_cents <> 0)
            or exists (select 1 from public.expense_shares s where s.expense_id = e.id and s.member_id = m.id and s.amount_cents <> 0))), '[]'),
        'my_decisions', coalesce((select jsonb_agg(to_jsonb(a) order by a.decided_at, a.expense_id)
          from public.expense_approvals a where a.member_id = m.id), '[]'),
        'my_messages', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.id)
          from public.expense_messages x where x.member_id = m.id), '[]'),
        'settlements', coalesce((select jsonb_agg(to_jsonb(s) order by s.settled_on, s.id)
          from public.settlements s where m.id in (s.from_member, s.to_member)), '[]'),
        'my_preapprovals', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at, p.id)
          from public.expense_preapprovals p where m.id in (p.requested_by_member, p.decided_by_member)), '[]'),
        'my_agreements', coalesce((select jsonb_agg(to_jsonb(a) order by a.kind)
          from public.group_agreements a where a.member_id = m.id), '[]'),
        'reports_i_created', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'period_from', r.period_from,
              'period_to', r.period_to, 'created_at', r.created_at, 'hash', r.hash) order by r.created_at)
          from public.legal_reports r where r.group_id = g.id and r.created_by = uid), '[]'))
        order by m.left_at, m.id)
      from public.group_members m join public.groups g on g.id = m.group_id
      where m.user_id = uid and m.left_at is not null
        and not exists (select 1 from public.group_members y where y.group_id = m.group_id and y.user_id = uid and y.left_at is null)), '[]'));
end;
$$;

revoke execute on function public.borrar_recibo(uuid, text), public.borrar_mis_recibos(), public.mis_recibos(uuid),
  public.mis_otros_datos() from public, anon;
grant execute on function public.borrar_recibo(uuid, text), public.borrar_mis_recibos(), public.mis_recibos(uuid),
  public.mis_otros_datos() to authenticated;

-- ---------- Tarea diaria ----------
-- Igual que en 20261227200000_edad_y_prueba, más los recibos que la app no pudo borrar.
create or replace function private.tareas_diarias()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g record; apuntados integer := 0; plazos integer := 0; fallos integer := 0; limpio jsonb; grupos integer := 0; salida jsonb;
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
  begin
    delete from private.consent_proofs where account_deleted_at < now() - interval '3 years';
  exception when others then
    fallos := fallos + 1;
    raise warning 'Tarea diaria: borrar pruebas de aceptación antiguas ha fallado: %', sqlerrm;
  end;
  begin
    -- El archivo lo borra la app en el momento. Si no pudo, se encarga a la bandeja; si ya no está, la petición sobra.
    delete from private.receipt_removals r
     where not exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = r.path);
    perform private.encolar('borrar_archivo', 'borrar:' || r.path, jsonb_build_object('bucket', 'receipts', 'path', r.path))
    from private.receipt_removals r where r.asked_at < now() - interval '1 hour';
  exception when others then
    fallos := fallos + 1;
    raise warning 'Tarea diaria: encargar el borrado de recibos ha fallado: %', sqlerrm;
  end;
  perform private.cambiar_sal();
  salida := jsonb_build_object('grupos_borrados', grupos, 'integridad', private.integridad(), 'recurrentes', apuntados, 'plazos', plazos, 'limpieza', limpio, 'fallos', fallos);
  insert into private.estado (clave, valor) values ('diaria', salida)
  on conflict (clave) do update set valor = excluded.valor, at = now();
  return salida;
end;
$$;
