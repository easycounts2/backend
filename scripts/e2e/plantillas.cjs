// El menú nuevo y la portada de cada tipo de grupo: «+», aceptar lo que se ve, recibos, metas y lo que cambia
// entre pareja, coparentalidad y viaje. Usa las cuentas de Ana y Bruno que deja flow.cjs.
const { chromium, devices, BASE, audit, menu } = require('./lib.cjs');
const { execSync } = require('child_process');

const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};
const q = (sql) =>
  execSync('psql -h localhost -U postgres rest -At -v ON_ERROR_STOP=1', {
    input: sql,
    env: { ...process.env, PGPASSWORD: 'postgres' },
  })
    .toString()
    .trim();
const as = (uid, sql) => q(`set request.jwt.claim.sub = '${uid}'; ${sql}`);
const last = (out) => out.match(/[0-9a-f-]{36}/g).at(-1);
const visible = (l) => l.filter({ visible: true });
const button = (p, name) => visible(p.getByRole('button', { name, exact: true })).last();
const field = (p, name) => visible(p.getByLabel(name, { exact: true })).last();
const sees = (p, t, timeout = 12000) =>
  visible(p.getByText(t))
    .first()
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );
const tabNames = async (p) =>
  (await visible(p.getByRole('tab')).allInnerTexts()).slice(0, -4).join(',').replace(/\n/g, '');

async function open(b, email, device = devices['iPhone 13']) {
  const ctx = await b.newContext({ ...device, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  ctx.setDefaultTimeout(12000);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(BASE + '/acceso');
  await p.getByLabel('Email').first().fill(email);
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));
  return p;
}
async function look(p, name) {
  await p.waitForTimeout(800);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/plantillas-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}

(async () => {
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [anaId, brunoId] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const group = (name, kind) => {
    const g = last(as(anaId, `select public.crear_grupo('${name}', '${kind}', 'EUR', true)`));
    q(
      `insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${brunoId}', 'Bruno', 'member')`,
    );
    return g;
  };
  const member = (g, u) => q(`select id from group_members where group_id = '${g}' and user_id = '${u}'`);
  /** Lo apunta y lo paga Bruno, a medias: espera a Ana. */
  const add = (g, what, cents, day = 'current_date') => {
    const [a, b] = [member(g, anaId), member(g, brunoId)];
    const half = Math.floor(cents / 2);
    return last(
      as(
        brunoId,
        `select public.guardar_gasto(p_group => '${g}', p_description => '${what}', p_amount_cents => ${cents},
          p_payers => '[{"member_id":"${b}","amount_cents":${cents}}]',
          p_shares => '[{"member_id":"${a}","amount_cents":${half}},{"member_id":"${b}","amount_cents":${cents - half}}]',
          p_split => 'equal', p_category => 'casa', p_spent_at => ${day}, p_client_key => gen_random_uuid())`,
      ),
    );
  };
  const status = (g) =>
    q(`select string_agg(status::text, ',' order by description) from expenses where group_id = '${g}'`);
  const casa = group('Casa Plantilla', 'pareja');
  const hijos = group('Hijos Plantilla', 'coparentalidad');
  const viaje = group('Viaje Plantilla', 'viaje');
  const evento = group('Boda Plantilla', 'evento');
  const piso = group('Piso Plantilla', 'piso');
  const familia = group('Familia Plantilla', 'familia');
  const amigos = group('Amigos Plantilla', 'amigos');
  const otro = group('Otro Plantilla', 'otro');
  add(casa, 'Compra', 8421);
  add(casa, 'Cine', 1500);
  add(hijos, 'Dentista', 6000);
  add(viaje, 'Hotel', 20000, 'current_date - 60');
  q(`insert into recurring_expenses (group_id, description, amount_cents, payer_member, members, frequency, anchor_on, next_on, created_by)
     values ('${casa}', 'Internet', 3900, '${member(casa, anaId)}', array['${member(casa, anaId)}','${member(casa, brunoId)}']::uuid[],
       'monthly', current_date + 1, current_date + 1, '${anaId}')`);

  const b = await chromium.launch();
  const p = await open(b, 'ana@prueba.es');

  console.log('\n== Pareja');
  await p.goto(`${BASE}/grupos/${casa}`);
  check(await sees(p, 'Este mes aún no cuenta ningún gasto'), 'lo que espera respuesta no suma en el titular');
  check((await tabNames(p)) === 'Este mes,Acuerdo,Repaso,Metas', `pestañas de pareja: ${await tabNames(p)}`);
  check(await sees(p, '2 gastos'), 'la tarjeta dice cuántos esperan');
  check(await sees(p, /Tú y Bruno/i), 'pone a quiénes');
  await look(p, 'pareja');

  await button(p, 'Añadir gasto').click();
  await p.waitForURL(new RegExp(`${casa}/gasto/nuevo`));
  check(true, '«+» apunta en el grupo abierto');
  check(await button(p, 'Añadir gasto').isDisabled(), 'y no se abre encima de sí mismo');
  await p.goto(`${BASE}/grupos/${casa}`);

  console.log('\n== Gastos');
  await visible(p.getByText('Ver todos')).last().click();
  await p.waitForURL(/\/gastos/);
  check(await sees(p, /Sin tique · tu parte, 42,10/), 'cada fila dice si hay tique y tu parte');
  await look(p, 'gastos');
  check(status(casa) === 'pending,pending', 'mirar la lista no acepta nada');
  await button(p, 'Aceptar los 2').click();
  check(
    (await sees(p, 'Bruno te pasa').then((x) => !x)) && (await sees(p, 'Le pasas a Bruno')),
    'el saldo sale debajo',
  );
  check(status(casa) === 'accepted,accepted', 'aceptar los 2 acepta los dos en el servidor');
  await p.goto(`${BASE}/grupos/${casa}`);
  check(await sees(p, /Lleváis 99,21.€ juntos este mes/), 'el titular suma lo aceptado, con sus céntimos');
  check(await sees(p, /le pasarías 49,60.€ a Bruno/), 'y dice qué pasaría si se cerrara hoy');
  check((await p.getByText(/ingún gasto pendiente|Estáis al día/).count()) === 0, 'debiendo dinero no dice «al día»');

  console.log('\n== Recibos');
  await p.goto(`${BASE}/grupos/${casa}/calendario`);
  const nextMonth = q('select extract(month from current_date + 1) <> extract(month from current_date)') === 't';
  if (nextMonth) await button(p, 'Mes siguiente').click();
  check(await sees(p, 'Internet'), 'el recibo fijo sale en su mes');
  check(await sees(p, /tu parte, 19,50/), 'con tu parte');
  await look(p, 'calendario');

  console.log('\n== Metas');
  await p.goto(`${BASE}/grupos/${casa}?ver=goals`);
  await button(p, 'Nueva meta').click();
  await field(p, 'Para qué').fill('Lisboa');
  await field(p, 'Cuánto hace falta').fill('900');
  await button(p, 'Guardar meta').dblclick();
  await button(p, 'Apartar').click();
  await field(p, 'Importe').fill('300');
  await button(p, 'Apuntar lo que aparto').click();
  check(await sees(p, /300.€ de 900.€/), 'la meta suma lo apartado');
  check(await sees(p, /Tú has apartado 300,00.€/), 'y te dice lo tuyo');
  await look(p, 'metas');
  check(q(`select count(*) from private.goals where group_id = '${casa}'`) === '1', 'un doble toque no crea dos metas');
  await button(p, 'Sacar').click();
  await field(p, 'Importe').fill('301');
  await button(p, 'Sacar de lo que aparté').click();
  check(await sees(p, 'No puedes quitar más de lo que has puesto'), 'no se saca más de lo propio');
  const bruno = await open(b, 'bruno@prueba.es');
  await bruno.goto(`${BASE}/grupos/${casa}?ver=goals`);
  check(await sees(bruno, /300.€ de 900.€/), 'Bruno ve el total');
  check((await bruno.getByText(/has apartado/).count()) === 0, 'pero no se le dice quién ha puesto cuánto');
  check(status(casa) === 'accepted,accepted', 'apartar no es un gasto ni toca el saldo');

  console.log('\n== Repaso y acuerdo');
  for (const [name, text] of [
    ['Repaso', 'Recibos que faltan'],
    ['Acuerdo', 'Cuando se acepta'],
  ]) {
    await visible(p.getByRole('tab', { name, exact: true })).click();
    check(await sees(p, text), `${name} abre su contenido`);
    await look(p, name.toLowerCase());
  }

  console.log('\n== Coparentalidad');
  await p.goto(`${BASE}/grupos/${hijos}`);
  check(await sees(p, '1 gasto'), 'también avisa de lo que espera');
  check((await tabNames(p)) === 'Este mes,Hijos,Informe,Acuerdo', `pestañas de coparentalidad: ${await tabNames(p)}`);
  check((await p.getByText(/Repaso|Meta|cerraseis/).count()) === 0, 'sin metas, repaso ni «si cerraseis hoy»');
  await look(p, 'coparentalidad');
  await p.goto(`${BASE}/grupos/${hijos}/gastos`);
  await button(p, 'Revisar 1 gasto').click();
  await p.waitForURL(/revisar/);
  check(status(hijos) === 'pending', 'entre dos casas se revisa uno a uno: el botón no acepta');

  console.log('\n== Viaje');
  await p.goto(`${BASE}/grupos/${viaje}`);
  check(await sees(p, 'Aún no cuenta ningún gasto'), 'un viaje no va por meses');
  check((await tabNames(p)) === 'El viaje,Día a día,Saldos,Metas', `pestañas de viaje: ${await tabNames(p)}`);
  await p.goto(`${BASE}/grupos/${viaje}/gastos`);
  check(await sees(p, 'Hotel'), 'y enseña el gasto de hace dos meses');
  // Importes impares a propósito: cada día y cada categoría tienen que sumar justo el titular.
  const yes = (g) =>
    q(`select id from expenses where group_id = '${g}' and status = 'pending'`)
      .split('\n')
      .forEach((e) => as(anaId, `select public.decidir_gasto('${e}', true)`));
  add(viaje, 'Museo', 3333, 'current_date - 1');
  add(viaje, 'Comida', 1001);
  yes(viaje);
  add(viaje, 'Sin aceptar', 7777);
  await p.goto(`${BASE}/grupos/${viaje}`);
  check(await sees(p, /El viaje va por 243,34/), 'el titular suma lo aceptado, sin lo pendiente');
  check(await sees(p, '10,01 €'), 'la tarjeta de hoy dice lo de hoy');
  await visible(p.getByRole('tab', { name: 'Día a día', exact: true })).click();
  for (const x of ['Hoy', 'Ayer', 'Sin aceptar']) check(await sees(p, x), `día a día: sale «${x}»`);
  check(await sees(p, '33,33 €'), 'cada día lleva su suma');
  await look(p, 'viaje-dias');

  console.log('\n== Piso, familia, amigos y otro');
  for (const [g, name, want, open_, text] of [
    [piso, 'piso', 'Este mes,Recibos,Saldos,Acuerdo', 'Recibos', /Añade el alquiler, la luz o internet una vez/],
    [familia, 'familia', 'Este mes,Presupuesto,Metas,Acuerdo', 'Presupuesto', 'Todavía no hay presupuesto.'],
    [amigos, 'amigos', 'Gastos,Quedadas,Saldos,Acuerdo', 'Quedadas', /saldrá aquí en su día/],
    [otro, 'otro', 'Este mes,Saldos,En qué se va,Acuerdo', 'En qué se va', 'Todavía no cuenta ningún gasto.'],
  ]) {
    await p.goto(`${BASE}/grupos/${g}`);
    check(await sees(p, 'Para empezar'), `${name}: vacío, propone primeros gastos`);
    check((await tabNames(p)) === want, `pestañas de ${name}: ${await tabNames(p)}`);
    await look(p, name);
    await visible(p.getByRole('tab', { name: open_, exact: true })).click();
    check(await sees(p, text), `${name}: ${open_} explica qué falta`);
    await look(p, `${name}-vacio`);
  }
  await p.goto(`${BASE}/grupos/${piso}`);
  await button(p, 'Alquiler').click();
  await p.waitForURL(/gasto\/nuevo/);
  check((await field(p, 'Concepto').inputValue()) === 'Alquiler', 'un primer gasto propuesto rellena el concepto');
  check(status(piso) === '', 'y no apunta nada por su cuenta');
  add(piso, 'Compra', 2501);
  await p.goto(`${BASE}/grupos/${piso}`);
  check(await sees(p, '1 gasto'), 'piso: avisa de lo que espera');
  check((await visible(p.getByText('Para empezar')).count()) === 0, 'con gastos, las propuestas se quitan');

  console.log('\n== Evento');
  await p.goto(`${BASE}/grupos/${evento}`);
  check(await sees(p, 'Aún no cuenta ningún gasto'), 'un evento tampoco va por meses');
  check((await tabNames(p)) === 'El evento,En qué se va,Saldos,Metas', `pestañas de evento: ${await tabNames(p)}`);
  await look(p, 'evento');
  add(evento, 'Regalo', 5001);
  add(evento, 'Flores', 2502);
  yes(evento);
  await p.goto(`${BASE}/grupos/${evento}?ver=spend`);
  check(await sees(p, '75,03 €'), 'evento: las categorías suman justo el total');
  await look(p, 'evento-gasto');
  await p.goto(`${BASE}/grupos/nuevo`);
  await p.getByRole('radio', { name: 'Viajes', exact: true }).waitFor();
  check((await p.getByRole('radio', { name: 'Eventos', exact: true }).count()) === 0, 'Eventos va en «Más opciones»');
  await button(p, 'Más opciones').click();
  await p.getByRole('radio', { name: 'Eventos', exact: true }).click();
  await look(p, 'nuevo-grupo');
  await button(p, 'Crear grupo').click();
  await p.waitForURL(/invitar/);
  check(
    q(`select count(*) from groups where kind = 'evento' and name = 'El evento'`) === '1',
    'se crea un evento desde «Nuevo grupo»',
  );

  console.log('\n== Mi dinero');
  await p.goto(BASE);
  await menu(p).nth(3).click();
  await p.waitForURL(/\/perfil$/);
  await button(p, /^Mi dinero/).click();
  await p.waitForURL(/\/dinero$/);
  check(await sees(p, /Este mes te tocan/), 'dice tu parte del mes');
  check(await sees(p, 'Casa Plantilla'), 'grupo a grupo');
  await look(p, 'dinero');

  console.log('\n== Calendario');
  await p.goto(BASE);
  await menu(p).nth(1).click();
  await p.waitForURL(/\/calendario$/);
  await p.getByRole('button', { name: 'Mes siguiente' }).filter({ visible: true }).last().click();
  check(await sees(p, 'Internet'), 'los recibos de los grupos salen en el calendario de todos');
  await look(p, 'calendario');

  const errors = [...p.errors, ...bruno.errors];
  check(!errors.length, `sin errores de página ${errors.join(' | ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLOS` : '\nTODO BIEN');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.log('FALLA ' + e.message);
  process.exit(1);
});
