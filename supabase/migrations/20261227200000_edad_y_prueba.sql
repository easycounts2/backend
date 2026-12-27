-- =====================================================================
-- easycounts · Mayoría de edad y prueba de aceptación (plan aprobado por Sergio el 27/12/2026)
--
-- 1. EDAD. easycounts es para mayores de 18 años (Sergio, 27/12). Se pregunta con una casilla, sin fecha de nacimiento:
--    no hace falta saber más. Una cuenta nueva que no la haya marcado queda con `must_confirm_age` y la puerta única
--    (antes_de_peticion) no la deja pasar de su perfil, venga de la pantalla que venga.
--    NACE APAGADO: la web publicada antes que este cambio no manda la casilla y nadie podría darse de alta. Se enciende
--    después de publicar la web:  select private.exigir_edad(true);
--    A quien ya tenía cuenta no se le frena: se le preguntará una sola vez, con los textos definitivos.
--
-- 2. PRUEBA. Al borrar la cuenta se iba también la constancia de haber aceptado las condiciones. Ahora queda aparte qué
--    se aceptó, qué versión y cuándo, con una huella del correo en vez del correo. La huella lleva clave: sin ella no
--    se puede adivinar probando direcciones. Se borra sola a los tres años (plazo propuesto; lo confirma el abogado).
--    De un invitado no se guarda nada: sin correo no habría forma de saber de quién es.
--
-- Prueba: edad_y_prueba_test.sql. Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================

-- ---------- Edad ----------
alter table public.profiles add column adult_confirmed_at timestamptz,
  add column must_confirm_age boolean not null default false;
alter table public.consent_events drop constraint consent_events_kind_check,
  add constraint consent_events_kind_check check (kind in ('terms', 'privacy', 'marketing', 'adult'));

create or replace function private.exigir_edad(p_on boolean)
returns void language sql security definer set search_path = '' as $$
  insert into private.estado (clave, valor) values ('edad', jsonb_build_object('exigir', p_on))
  on conflict (clave) do update set valor = excluded.valor, at = now();
$$;
revoke execute on function private.exigir_edad(boolean) from public, anon, authenticated;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  version text := nullif(meta ->> 'consent_version', '');
  marketing boolean := coalesce((meta ->> 'marketing_opt_in')::boolean, false);
  accepted boolean := coalesce((meta ->> 'terms_accepted')::boolean, false) and version is not null;
  adult boolean := accepted and coalesce((meta ->> 'adult_confirmed')::boolean, false);
  exigir boolean := coalesce((select (valor ->> 'exigir')::boolean from private.estado where clave = 'edad'), false);
begin
  insert into public.profiles (id, display_name, terms_accepted_at, privacy_accepted_at, consent_version,
                               marketing_opt_in, marketing_updated_at, adult_confirmed_at, must_confirm_age)
  values (
    new.id,
    left(coalesce(nullif(trim(meta ->> 'display_name'), ''), nullif(trim(meta ->> 'full_name'), ''),
                  nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Usuario'), 60),
    case when accepted then now() end,
    case when accepted then now() end,
    case when accepted then version end,
    accepted and marketing,
    case when accepted then now() end,
    case when adult then now() end,
    exigir and not adult
  );
  if accepted then
    insert into public.consent_events (user_id, kind, granted, version, source) values
      (new.id, 'terms', true, version, 'registro'),
      (new.id, 'privacy', true, version, 'registro'),
      (new.id, 'marketing', marketing, version, 'registro');
  end if;
  if adult then
    insert into public.consent_events (user_id, kind, granted, version, source) values (new.id, 'adult', true, version, 'registro');
  end if;
  return new;
end;
$$;

-- Aparte de registrar_consentimientos, que conserva su firma: hay móviles y pestañas con la versión anterior.
create or replace function public.confirmar_edad(p_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Hace falta iniciar sesión' using errcode = '42501'; end if;
  if coalesce(trim(p_version), '') = '' then raise exception 'Falta la versión de los textos legales' using errcode = '22023'; end if;
  -- Con dos toques o al reintentar no se repite: vale la primera vez.
  update public.profiles set adult_confirmed_at = now(), must_confirm_age = false where id = uid and adult_confirmed_at is null;
  if found then
    insert into public.consent_events (user_id, kind, granted, version) values (uid, 'adult', true, p_version);
  end if;
end;
$$;
revoke execute on function public.confirmar_edad(text) from public, anon;
grant execute on function public.confirmar_edad(text) to authenticated;

-- ---------- La puerta única, también para la edad ----------
-- Igual que en 20261224091147_limites_y_salud, más el bloque de la edad. Va antes de la salida de «solo lectura».
create or replace function private.antes_de_peticion()
returns void language plpgsql security definer set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  quien text := (select auth.uid())::text;
  -- La primera de x-forwarded-for la puede escribir cualquiera; cf-connecting-ip la pone la red de Supabase.
  ip text := coalesce(h ->> 'cf-connecting-ip', btrim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)));
  ruta text := coalesce(current_setting('request.path', true), '');
  fn text := substring(ruta from '/?rpc/([a-z_]+)$');
  ok boolean := true;
begin
  perform set_config('response.headers', '[{"Cache-Control": "no-store"}]', true);
  -- Falta decir que tiene 18 años o más: solo puede confirmarlo, ver lo suyo, mirar una invitación o marcharse.
  if quien is not null
     and coalesce(fn, regexp_replace(ruta, '^.*/', '')) not in ('profiles', 'consent_events', 'registrar_consentimientos',
       'confirmar_edad', 'borrar_mi_cuenta', 'borrar_mi_cuenta_invitado', 'ver_invitacion', 'registrar_eventos')
     and exists (select 1 from public.profiles p where p.id = quien::uuid and p.must_confirm_age) then
    raise sqlstate 'PGRST' using
      message = json_build_object('code', 'edad_sin_confirmar', 'message', 'Confirma que tienes 18 años o más para continuar.')::text,
      detail = json_build_object('status', 403, 'headers', json_build_object('Cache-Control', 'no-store'))::text;
  end if;
  if current_setting('transaction_read_only') = 'on' or coalesce((select auth.jwt()) ->> 'role', '') = 'service_role' then return; end if;
  begin
    if quien is not null then
      -- 600 al minuto: importar un año de gastos de golpe cabe.
      ok := private.gastar('u:' || quien, interval '1 minute', 600);
      ok := ok and case fn
        when 'crear_grupo' then private.gastar('g:' || quien, interval '1 hour', 30)
        when 'crear_invitacion' then private.gastar('i:' || quien, interval '1 hour', 60)
        when 'pedir_entrada' then private.gastar('e:' || quien, interval '1 hour', 30)
        when 'generar_informe' then private.gastar('f:' || quien, interval '1 hour', 60)
        when 'proponer_mediador' then private.gastar('m:' || quien, interval '1 hour', 20)
        else true end;
    end if;
    if ip <> '' then
      ok := private.gastar('c:' || ip, interval '1 minute', 3000) and ok;
      if fn = 'ver_como_mediador' then ok := private.gastar('v:' || ip, interval '1 hour', 120) and ok; end if;
    end if;
  exception when others then
    ok := true;
  end;
  if not ok then
    raise sqlstate 'PGRST' using
      message = json_build_object('code', '429', 'message', 'Demasiadas peticiones seguidas. Espera un momento y vuelve a intentarlo.')::text,
      detail = json_build_object('status', 429, 'headers', json_build_object('Retry-After', '60'))::text;
  end if;
end;
$$;

-- ---------- La prueba que queda al borrar la cuenta ----------
create table private.consent_proofs (
  id bigint generated always as identity primary key,
  email_hash text not null,
  kind text not null,
  version text not null,
  source text not null,
  accepted_at timestamptz not null,
  account_deleted_at timestamptz not null default now()
);
create index on private.consent_proofs (email_hash);
create index on private.consent_proofs (account_deleted_at);
alter table private.consent_proofs enable row level security;
revoke all on private.consent_proofs from public, anon, authenticated;

-- La clave de las huellas. No cambia: si se pierde, las pruebas guardadas ya no se pueden buscar.
insert into private.estado (clave, valor)
values ('clave_pruebas', jsonb_build_object('clave', gen_random_uuid()::text || gen_random_uuid()::text));

create or replace function private.huella_correo(p_email text)
returns text language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to((select valor ->> 'clave' from private.estado where clave = 'clave_pruebas') || lower(btrim(p_email)), 'UTF8')), 'hex');
$$;

-- En auth.users y no en borrar_mi_cuenta: vale igual si la cuenta se borra desde el panel de Supabase.
create or replace function private.guardar_prueba()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(btrim(old.email), '') <> '' then
    insert into private.consent_proofs (email_hash, kind, version, source, accepted_at)
    select private.huella_correo(old.email), c.kind, c.version, c.source, c.created_at
    from public.consent_events c where c.user_id = old.id and c.granted and c.kind in ('terms', 'privacy', 'adult');
  end if;
  return old;
end;
$$;
create trigger t_guardar_prueba before delete on auth.users for each row execute function private.guardar_prueba();

-- Para contestar a una reclamación: con el correo que da la persona. Solo desde el panel, nunca desde la app.
create or replace function private.buscar_prueba(p_email text)
returns table (kind text, version text, source text, accepted_at timestamptz, account_deleted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.kind, p.version, p.source, p.accepted_at, p.account_deleted_at
  from private.consent_proofs p where p.email_hash = private.huella_correo(p_email) order by p.accepted_at, p.kind;
$$;
revoke execute on function private.huella_correo(text), private.guardar_prueba(), private.buscar_prueba(text) from public, anon, authenticated;

-- ---------- Tarea diaria ----------
-- Igual que en 20261224091147_limites_y_salud, más el borrado de las pruebas de hace más de tres años.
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
  perform private.cambiar_sal();
  salida := jsonb_build_object('grupos_borrados', grupos, 'integridad', private.integridad(), 'recurrentes', apuntados, 'plazos', plazos, 'limpieza', limpio, 'fallos', fallos);
  insert into private.estado (clave, valor) values ('diaria', salida)
  on conflict (clave) do update set valor = excluded.valor, at = now();
  return salida;
end;
$$;
