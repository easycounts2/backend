-- Banco: solo con pase o prueba, y pocas lecturas por semana. La app no llega a nada de esto.
\set ON_ERROR_STOP on
begin;
set local timezone = 'Europe/Madrid';
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a8', 'ana-p@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000b8', 'bruno-p@example.com', '{"display_name":"Bruno"}');

do $$
declare
  ana uuid := '00000000-0000-0000-0000-0000000000a8'; bruno uuid := '00000000-0000-0000-0000-0000000000b8';
  h text := encode(sha256('uno'), 'hex'); p uuid := gen_random_uuid(); g uuid;
begin
  update private.bank_settings set provider = 'simulado', enabled = true;
  assert (select needs_pass and weekly_reads = 1 from private.bank_settings), 'el pase y el tope no nacen puestos';
  assert public.banco_empezar(ana, h, 'b1', 'Banco Uno', 'app') = 'bien', 'con el cobro apagado no hace falta pase';

  perform set_config('request.jwt.claim.sub', ana::text, true);
  g := public.crear_grupo('Piso', 'piso');
  insert into public.group_members (group_id, user_id, display_name) values (g, bruno, 'Bruno');
  perform public.banco_guardar(ana, p, 'simulado', 'Banco Uno', repeat('x', 40), now() + interval '180 days');

  -- Con el cobro encendido y sin pase: ni empezar ni leer, pero sí desconectar.
  update public.billing_config set enabled = true;
  delete from public.group_entitlements where group_id = g;
  assert public.banco_empezar(ana, h, 'b1', 'Banco Uno', 'app') = 'sin_pase', 'conecta sin pase';
  assert public.banco_pedir_lectura(ana) = 'sin_pase', 'lee sin pase';
  assert not exists (select 1 from private.bank_reads), 'una lectura negada cuenta';
  update private.bank_settings set needs_pass = false;
  assert public.banco_pedir_lectura(ana) = 'bien', 'el ajuste no abre';
  update private.bank_settings set needs_pass = true; delete from private.bank_reads;

  -- La prueba vale igual que el pase, y vale para todo el grupo.
  insert into public.group_entitlements (group_id, premium_until, source) values (g, now() + interval '1 day', 'trial');
  assert public.banco_empezar(bruno, encode(sha256('dos'), 'hex'), 'b1', 'Banco Uno', 'app') = 'bien', 'el pase no vale para Bruno';
  update public.group_members set left_at = now() where group_id = g and user_id = bruno;
  assert public.banco_pedir_lectura(bruno) = 'sin_pase', 'vale el pase de un grupo que dejó';

  -- Tres en siete días, si se pone en tres.
  update private.bank_settings set weekly_reads = 3;
  assert public.banco_pedir_lectura(ana) = 'bien' and public.banco_pedir_lectura(ana) = 'bien'
    and public.banco_pedir_lectura(ana) = 'bien', 'no deja leer tres';
  assert public.banco_pedir_lectura(ana) = 'semana', 'no hay tope por semana';
  perform public.banco_borrar(ana, p);
  perform public.banco_guardar(ana, p, 'simulado', 'Banco Uno', repeat('y', 40), now() + interval '180 days');
  assert public.banco_pedir_lectura(ana) = 'semana', 'reconectar regala lecturas';
  -- El banco falló: se devuelve una, y solo una.
  perform public.banco_devolver_lectura(ana);
  assert public.banco_pedir_lectura(ana) = 'bien' and public.banco_pedir_lectura(ana) = 'semana', 'devuelve de más o de menos';
  -- Va hacia atrás: al cumplirse los siete días de la primera, cabe otra.
  update private.bank_reads set at = now() - interval '7 days 1 minute'
    where ctid = (select ctid from private.bank_reads where user_id = ana order by at limit 1);
  assert public.banco_pedir_lectura(ana) = 'bien' and public.banco_pedir_lectura(ana) = 'semana', 'la semana no corre';

  update private.bank_reads set at = now() - interval '6 days';
  update private.bank_connections set reads = 40, reads_on = current_date;
  assert public.banco_pedir_lectura(ana) = 'demasiadas', 'el tope del día ya no cuenta';

  delete from auth.users where id = ana;
  assert not exists (select 1 from private.bank_reads), 'quedan fechas de una cuenta borrada';
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.banco_pedir_lectura(uuid)', 'public.banco_devolver_lectura(uuid)', 'private.banco_con_pase(uuid)'] loop
    assert not has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'), f;
  end loop;
  assert not has_table_privilege('authenticated', 'private.bank_reads', 'select'), 'la app lee las lecturas';
  raise notice 'banco_pase_y_tope: OK';
end $$;
rollback;
