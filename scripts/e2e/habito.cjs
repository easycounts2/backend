// Apuntar desde el inicio, cambiar de grupo sin perder lo escrito, concepto opcional, salidas de las pantallas
// vacías, reparto de la última vez, dato al quedar al día y resumen del año.
// Se lanza después de uso-diario.cjs (ver run.sh); usa las cuentas de Ana y Bruno que deja flow.cjs.
const { chromium, devices, BASE, audit } = require('./lib.cjs');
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
const sees = (p, t, timeout = 15000) =>
  visible(p.getByText(t))
    .first()
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );
async function open(b, email, device = devices['iPhone 13']) {
  const ctx = await b.newContext({ ...device, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  ctx.setDefaultTimeout(12000);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(BASE + '/acceso');
  await p.getByLabel('Correo').first().fill(email);
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));
  return p;
}
async function look(p, name) {
  await p.waitForTimeout(1000);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/habito-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}

(async () => {
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [anaId, brunoId] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const group = (name, kind) => {
    const g = last(as(anaId, `select public.crear_grupo('${name}', '${kind}', 'EUR', false)`));
    q(
      `insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${brunoId}', 'Bruno', 'member')`,
    );
    return g;
  };
  const piso = group('Piso Hábito', 'piso');
  const viaje = group('Viaje Hábito', 'viaje');
  const hijos = group('Hijos Hábito', 'coparentalidad');
  const member = (g, u) => q(`select id from group_members where group_id = '${g}' and user_id = '${u}'`);
  const add = (g, what, cents, day, mine = 0.5) => {
    const [a, b] = [member(g, anaId), member(g, brunoId)];
    const part = Math.round(cents * mine);
    const e = last(
      as(
        anaId,
        `select public.guardar_gasto(p_group => '${g}', p_description => '${what}', p_amount_cents => ${cents},
          p_payers => '[{"member_id":"${a}","amount_cents":${cents}}]',
          p_shares => '[{"member_id":"${a}","amount_cents":${part},"weight":${mine * 10000}},{"member_id":"${b}","amount_cents":${cents - part},"weight":${10000 - mine * 10000}}]',
          p_split => 'percent', p_category => 'casa', p_spent_at => '${day}', p_client_key => gen_random_uuid())`,
      ),
    );
    as(brunoId, `select public.decidir_gasto('${e}', true)`);
    return e;
  };
  const month = (n) => q(`select (date_trunc('month', current_date) - interval '${n} month')::date::text`);
  add(piso, 'Luz', 10000, month(2), 0.7);
  const count = (g) => Number(q(`select count(*) from expenses where group_id = '${g}' and deleted_at is null`));

  const b = await chromium.launch();
  const p = await open(b, 'ana@prueba.es');

  console.log('\n== Desde el inicio');
  await p.goto(BASE + '/');
  await button(p, 'Editar').waitFor();
  await p.waitForTimeout(600);
  check(
    (await button(p, 'Añadir gasto').count()) === 1 &&
      (await p.getByText('Añadir gasto', { exact: true }).count()) === 0 &&
      (await p.getByText('Dos permisos').count()) === 0,
    '«Tus grupos» queda limpia: el gasto se apunta con «+», sin otro botón ni permisos',
  );
  await look(p, 'inicio');
  await p.goto(BASE + '/gasto');
  await p.waitForURL(/gasto\/nuevo/);
  check(await sees(p, 'Hijos Hábito'), 'sin usar ninguno, propone el grupo más nuevo y se ve cuál es');
  await field(p, 'Importe').fill('84,20');
  await button(p, 'Guardar gasto').click();
  check(
    (await sees(p, /Escribe un concepto|concepto/i)) && count(hijos) === 0,
    'en coparentalidad, sin concepto no se guarda',
  );
  await button(p, 'Hijos Hábito').click();
  await visible(p.getByRole('radio', { name: 'Viaje Hábito' }))
    .last()
    .click();
  await p.waitForURL((u) => u.pathname.includes(viaje));
  check((await field(p, 'Importe').inputValue()) === '84,20', 'al cambiar de grupo no se pierde el importe');
  // Sin los identificadores: uno al azar puede llevar «84» y no es el importe (una de cada ocho veces, más o menos).
  const sinIds = p.url().replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, 'id');
  check(!/84|importe|concepto/.test(sinIds), 'ni el importe ni el concepto van en la dirección');
  await look(p, 'nuevo');
  await button(p, 'Guardar gasto').click();
  await p.waitForURL((u) => u.pathname === `/grupos/${viaje}`);
  check(
    q(`select description || amount_cents from expenses where group_id = '${viaje}'`) === 'Gasto8420' &&
      count(hijos) === 0,
    'sin concepto se guarda como «Gasto», una sola vez y en el grupo elegido',
  );
  await p.goto(BASE + '/gasto');
  await p.waitForURL((u) => u.pathname.includes(viaje));
  check(true, 'la próxima vez propone el último usado');
  await p.goto(BASE + '/gasto');
  await p.waitForURL((u) => u.pathname.includes(viaje) && u.pathname.endsWith('/gasto/nuevo'));
  check(await sees(p, 'Viaje Hábito'), 'la dirección /gasto, la del acceso directo, lleva al mismo sitio');

  console.log('\n== Reparto de la última vez');
  await p.goto(`${BASE}/grupos/${piso}/gasto/nuevo`);
  await field(p, 'Importe').fill('50');
  await field(p, 'Concepto').fill('luz');
  check(await sees(p, /La última vez, «luz» fue Tú 70\s?% · Bruno 30\s?%/), 'propone el 70/30 de la última luz');
  const use = visible(p.getByRole('button', { name: 'Usar', exact: true })).last();
  await use.scrollIntoViewIfNeeded();
  await look(p, 'ultima-vez');
  await use.click();
  await button(p, 'Guardar gasto').click();
  await p.waitForURL((u) => u.pathname === `/grupos/${piso}`);
  check(
    q(
      `select string_agg(s.amount_cents::text, ',' order by s.amount_cents) from expense_shares s join expenses e on e.id = s.expense_id where e.group_id = '${piso}' and e.amount_cents = 5000`,
    ) === '1500,3500',
    'y se guarda al céntimo: 35 y 15',
  );

  console.log('\n== Pantallas vacías');
  await p.goto(`${BASE}/grupos/${piso}/buscar`);
  await field(p, 'Concepto, nota o importe').fill('taxi');
  check(await sees(p, 'Últimos gastos'), 'sin resultados, enseña lo último');
  await look(p, 'buscar-vacio');
  await button(p, 'Añadir «taxi»').click();
  await p.waitForURL(/gasto\/nuevo/);
  check((await field(p, 'Concepto').inputValue()) === 'taxi', '«taxi» llega escrito');
  await p.goto(`${BASE}/grupos/${piso}/estadisticas`);
  await button(p, 'Mes anterior').click();
  const label = q(
    `select (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from '${month(2)}'::date)] || ' ' || extract(year from '${month(2)}'::date)`,
  );
  await look(p, 'mes-vacio');
  await button(p, `Ver ${label}`).click();
  check(await sees(p, /^100,00/), 'del mes vacío se va al último con gastos');

  console.log('\n== Al día');
  as(
    brunoId,
    `select public.decidir_gasto((select id from expenses where group_id = '${piso}' and amount_cents = 5000), true)`,
  );
  await p.goto(`${BASE}/grupos/${piso}/liquidar`);
  await button(p, 'Revisar').click();
  await button(p, 'Sí, registrar').click();
  check(await sees(p, /^1 gasto en [a-z]+$/), 'al quedar todo a cero, dice cuántos gastos lleva el mes');
  check(await sees(p, 'Ninguno queda pendiente'), 'y que nada espera');
  await look(p, 'al-dia');
  // En el viaje queda un gasto sin aceptar y en los hijos no se dice nunca.
  add(hijos, 'Libros', 2000, month(0));
  await p.goto(`${BASE}/grupos/${hijos}/liquidar`);
  await button(p, 'Revisar').click();
  await button(p, 'Sí, registrar').click();
  await button(p, 'Listo').waitFor();
  await p.waitForTimeout(1500);
  check(!(await sees(p, 'Ninguno queda pendiente', 500)), 'en coparentalidad, solo «al día»');

  console.log('\n== Vuestro año');
  const year = month(2).slice(0, 4);
  await p.goto(`${BASE}/grupos/${piso}/anual`);
  check(await sees(p, `Vuestro ${year}`), 'se abre directamente');
  await look(p, 'anual');
  const said = await visible(p.locator('[role="img"][aria-label^="Vuestro"]')).first().getAttribute('aria-label');
  check(/gastos? repartidos?/.test(said) && !/€|Luz|Bruno|Piso/.test(said), `sin importes ni nombres: ${said}`);
  await p.goto(`${BASE}/grupos/${hijos}/anual`);
  check(await sees(p, /no hay resumen para compartir/), 'en coparentalidad no se compone');

  console.log('\n== Móvil estrecho y escritorio');
  for (const [name, device] of [
    ['estrecho', { ...devices['iPhone 13'], viewport: { width: 320, height: 640 } }],
    ['escritorio', { viewport: { width: 1280, height: 800 } }],
  ]) {
    const x = await open(b, 'ana@prueba.es', device);
    await x.goto(BASE + '/');
    await button(x, 'Editar').waitFor();
    await look(x, `inicio-${name}`);
    await x.goto(`${BASE}/grupos/${piso}/anual`);
    await sees(x, `Vuestro ${year}`);
    await look(x, `anual-${name}`);
    check(!x.errors.length, `${name}: sin errores de página ${x.errors.join('; ')}`);
    await x.context().close();
  }
  check(!p.errors.length, `sin errores de página ${p.errors.join('; ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLOS` : '\nTODO BIEN');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
