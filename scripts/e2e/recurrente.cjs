// Marcar un gasto como recurrente: al apuntarlo, desde su ficha y sin conexión; quien lo recibe decide cada vez.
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
    env: { ...process.env, PGPASSWORD: 'postgres', PGTZ: 'Europe/Madrid' },
  })
    .toString()
    .trim();
const as = (uid, sql) => q(`set request.jwt.claim.sub = '${uid}'; ${sql}`);
const last = (out) => out.match(/[0-9a-f-]{36}/g).at(-1);
const visible = (l) => l.filter({ visible: true });
const button = (p, name) => visible(p.getByRole('button', { name, exact: true })).last();
const field = (p, name) => visible(p.getByLabel(name, { exact: true })).last();
const repeats = (p) => visible(p.getByRole('switch', { name: 'Gasto recurrente' })).last();
const radio = (p, name) => visible(p.getByRole('radio', { name, exact: true })).last();
const sees = (p, t, timeout = 15000) =>
  visible(p.getByText(t))
    .first()
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );
async function open(b, email, opts = {}) {
  const ctx = await b.newContext({
    ...devices['iPhone 13'],
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    ...opts,
  });
  ctx.setDefaultTimeout(12000);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(BASE + '/acceso');
  const en = opts.locale === 'en-GB';
  await p
    .getByLabel(en ? 'Email' : 'Correo')
    .first()
    .fill(email);
  await p
    .getByLabel(en ? 'Password' : 'Contraseña')
    .first()
    .fill('Contrasena-segura-1');
  await p
    .getByRole('button', { name: en ? 'Sign in' : 'Iniciar sesión' })
    .last()
    .click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));
  return p;
}
/** Captura, accesibilidad AA y nada que se salga por los lados. */
async function look(p, name, target) {
  if (target) await target.scrollIntoViewIfNeeded();
  await p.waitForTimeout(900);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/repetir-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(over <= 0, `${name}: nada se sale por los lados`);
}

(async () => {
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [anaId, brunoId] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const g = last(as(anaId, `select public.crear_grupo('Piso nuevo', 'piso', 'EUR', false)`));
  q(
    `insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${brunoId}', 'Bruno', 'member')`,
  );
  const member = (u) => q(`select id from group_members where group_id = '${g}' and user_id = '${u}'`);
  const [ana, bruno] = [member(anaId), member(brunoId)];
  const count = (what) =>
    q(
      `select (select count(*) from expenses where group_id='${g}' and description='${what}' and deleted_at is null)
       || ' ' || (select count(*) from recurring_expenses where group_id='${g}' and description='${what}' and deleted_at is null)`,
    );
  // El día es el del móvil (Madrid), no el de la base (UTC): de 00:00 a 01:00 no coinciden.
  const month = q(
    `select to_char(private.recurring_date((now() at time zone 'Europe/Madrid')::date, 'monthly', 1), 'DD/MM/YYYY')`,
  );
  const b = await chromium.launch();
  const a = await open(b, 'ana@prueba.es');
  const form = async (p, what, amount) => {
    await p.goto(`${BASE}/grupos/${g}/gasto/nuevo`);
    await field(p, 'Importe').fill(amount);
    await field(p, 'Concepto').fill(what);
    await button(p, 'Fecha, repetir y más').click();
  };

  console.log('\n== Al apuntarlo');
  await form(a, 'Alquiler', '700,01');
  await button(a, 'Ajustar reparto').click();
  await radio(a, 'Porcentaje').click();
  await field(a, 'Parte de Ana').fill('65');
  await field(a, 'Parte de Bruno').fill('35');
  await look(a, 'alta-apagado', repeats(a));
  await repeats(a).click();
  check(await sees(a, 'Este'), 'al encenderlo salen las fechas');
  check(
    (await a.getByRole('img', { name: new RegExp(`Se repetirá el ${month}`) }).count()) === 1,
    `la próxima fecha es ${month}, también para el lector de pantalla`,
  );
  await look(a, 'alta-encendido', visible(a.getByText(/^Mismo importe/)).last());
  await visible(a.getByText('Cada cuánto')).last().scrollIntoViewIfNeeded();
  await radio(a, 'Semana').click();
  check(await button(a, 'Guardar y repetir cada semana').isVisible(), 'el botón dice cada cuánto');
  await radio(a, 'Mes').click();
  // Doble toque de verdad: dos clics seguidos sobre el mismo botón.
  await button(a, 'Guardar y repetir cada mes').dblclick();
  await a.waitForURL((u) => !u.pathname.includes('nuevo'));
  check(count('Alquiler') === '1 1', 'doble toque: un gasto y una regla');
  check(
    q(`select r.split || ' ' || r.amount_cents || ' ' || (r.weights[array_position(r.members, '${ana}')]) || ' ' || r.next_on
       || ' ' || (e.id = r.source_expense) || ' ' || e.status
       from recurring_expenses r join expenses e on e.recurring_id = r.id where r.group_id='${g}'`) ===
      `percent 70001 6500 ${month.split('/').reverse().join('-')} true pending`,
    'la regla guarda lo mismo que el gasto, y el gasto sigue pendiente de Bruno',
  );

  console.log('\n== Lo que no se puede repetir, se dice');
  await form(a, 'A medias', '10');
  await repeats(a).click();
  await button(a, 'Pagaron varios').click();
  check(await sees(a, /tiene que pagarlo una sola persona/), 'con varios pagadores explica por qué no');
  await field(a, 'Lo que pagó Ana').fill('5');
  await field(a, 'Lo que pagó Bruno').fill('5');
  await button(a, 'Guardar y repetir cada mes').click();
  await a.waitForTimeout(800);
  check(count('A medias') === '0 0', 'no guarda a medias ni se olvida de repetirlo sin decirlo');
  await look(a, 'alta-varios', repeats(a));
  await repeats(a).click();
  await button(a, 'Guardar gasto').click();
  await a.waitForURL((u) => !u.pathname.includes('nuevo'));
  check(count('A medias') === '1 0', 'apagado, se guarda una sola vez');

  console.log('\n== Bruno decide cada vez');
  const rent = q(`select id from expenses where group_id='${g}' and description='Alquiler'`);
  const p = await open(b, 'bruno@prueba.es');
  await p.goto(`${BASE}/grupos/${g}/gasto/${rent}`);
  check(await sees(p, /Tu respuesta vale solo para este/), 'antes de aceptar sabe que se repite');
  await look(p, 'bruno-decide');
  await button(p, 'Aceptar').click();
  check(await sees(p, /Ya cuenta en el saldo/), 'lo acepta');
  check((await p.getByText('Dejar de repetir').count()) === 0, 'Bruno no puede pararlo: ni lo ve');
  q(`update expenses set spent_at = spent_at - 31 where id='${rent}';
     update recurring_expenses set anchor_on = anchor_on - 31, next_on = private.recurring_date(anchor_on - 31, 'monthly', 1) where group_id='${g}'`);
  await p.goto(`${BASE}/grupos/${g}`);
  await sees(p, 'Alquiler');
  await p.waitForTimeout(1200);
  check(
    q(`select string_agg(status::text || ' ' || (select amount_cents from expense_shares s where s.expense_id=e.id and s.member_id='${ana}'), ',' order by spent_at)
       from expenses e where group_id='${g}' and description='Alquiler'`) === 'accepted 45501,pending 45501',
    'al llegar la fecha entra el siguiente, al céntimo y otra vez pendiente',
  );

  console.log('\n== Desde la ficha');
  const net = last(
    as(
      anaId,
      `select public.guardar_gasto(p_group => '${g}', p_description => 'Internet', p_amount_cents => 3999,
        p_payers => '[{"member_id":"${ana}","amount_cents":3999}]',
        p_shares => '[{"member_id":"${ana}","amount_cents":2666,"weight":2},{"member_id":"${bruno}","amount_cents":1333,"weight":1}]',
        p_split => 'shares', p_category => 'casa', p_spent_at => current_date - 40, p_client_key => gen_random_uuid())`,
    ),
  );
  await p.goto(`${BASE}/grupos/${g}/gasto/${net}`);
  await sees(p, 'Internet');
  check((await p.getByText('Hacer recurrente').count()) === 0, 'a quien no lo apuntó no se le ofrece');
  await a.goto(`${BASE}/grupos/${g}/gasto/${net}`);
  await look(a, 'ficha', button(a, 'Hacer recurrente'));
  await button(a, 'Hacer recurrente').click();
  check(await sees(a, /ya han pasado no se apuntan/), 'un gasto de hace 40 días avisa de que no recupera fechas');
  await look(a, 'ficha-elegir', button(a, 'Repetir cada mes'));
  await button(a, 'Repetir cada mes').dblclick();
  check(await sees(a, 'Dejar de repetir'), 'queda marcado');
  check(count('Internet') === '1 1', 'una sola regla, y no apunta nada de golpe');
  check(await sees(a, 'Se repite cada mes.'), 'queda en el historial del gasto');
  await look(a, 'ficha-se-repite', button(a, 'Dejar de repetir'));

  await button(a, 'Cambiar o pausar').click();
  check(await sees(a, /Ana 2 partes.*Bruno 1 parte/), 'en Gastos recurrentes sale con sus partes');
  await visible(a.getByRole('button', { name: 'Editar', exact: true }))
    .first()
    .scrollIntoViewIfNeeded();
  await look(a, 'lista');
  const card = visible(a.getByRole('button', { name: 'Editar', exact: true }));
  const order = q(
    `select string_agg(description, ',' order by next_on) from recurring_expenses where group_id='${g}' and deleted_at is null`,
  ).split(',');
  await card.nth(order.indexOf('Internet')).click();
  check((await field(a, 'Partes de Ana').inputValue()) === '2', 'al editarla están sus partes');
  await field(a, 'Importe').fill('45,00');
  await look(a, 'lista-editar', field(a, 'Partes de Ana'));
  await button(a, 'Guardar').click();
  await sees(a, 'Gasto recurrente guardado.');
  check(
    q(`select split || ' ' || amount_cents || ' ' || category || ' ' || (next_on >= current_date) from recurring_expenses
       where group_id='${g}' and description='Internet'`) === 'shares 4500 casa true',
    'cambiarla conserva la categoría, el reparto y las fechas',
  );

  await a.goto(`${BASE}/grupos/${g}/gasto/${net}`);
  check(await sees(a, /Ha cambiado lo que se apuntará/), 'el cambio también queda en el historial');
  await button(a, 'Borrar gasto').click();
  check(await sees(a, /Borrarlo no para los siguientes/), 'al borrar avisa de que los siguientes siguen');
  await button(a, 'Cancelar').click();
  await button(a, 'Dejar de repetir').click();
  check(count('Internet') === '1 1', 'un solo toque no lo para');
  await button(a, 'Sí, dejar de repetirlo').click();
  check(await sees(a, 'Hacer recurrente'), 'se para y se puede volver a marcar');
  check(count('Internet') === '1 0', 'la regla se va y el gasto se queda');
  check(
    q(
      `select string_agg(action, ',' order by id) from audit_log where entity='recurring_expenses' and data->>'description'='Internet' and group_id='${g}'`,
    ) === 'insert,update,update',
    'crear, cambiar y parar quedan en el registro del grupo',
  );

  console.log('\n== Sin conexión');
  await form(a, 'Comedor', '90');
  await repeats(a).click();
  await radio(a, 'Semana').click();
  await a.context().setOffline(true);
  await button(a, 'Guardar y repetir cada semana').click();
  await a.waitForURL((u) => !u.pathname.includes('nuevo'));
  check(count('Comedor') === '0 0', 'sin red se queda en el móvil');
  await a.context().setOffline(false);
  await a.goto(`${BASE}/grupos/${g}`);
  for (let i = 0; i < 20 && count('Comedor') === '0 0'; i++) await a.waitForTimeout(500);
  check(count('Comedor') === '1 1', 'al volver la red llega el gasto con su repetición, una vez');

  console.log('\n== Otras pantallas');
  const wide = await open(b, 'ana@prueba.es', { ...devices['Desktop Chrome'], colorScheme: 'dark' });
  await form(wide, 'Alquiler', '700');
  await repeats(wide).click();
  await look(wide, 'escritorio-oscuro', visible(wide.getByText('Cada cuánto')).last());
  const small = await open(b, 'ana@prueba.es', {
    viewport: { width: 320, height: 640 },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  await form(small, 'Alquiler', '700');
  await repeats(small).click();
  await look(small, '320-oscuro-sin-movimiento', visible(small.getByText('Cada cuánto')).last());
  await small.goto(`${BASE}/grupos/${g}/gasto/${rent}`);
  await look(small, '320-oscuro-ficha', button(small, 'Dejar de repetir'));
  const eng = await open(b, 'ana@prueba.es', { locale: 'en-GB' });
  await eng.goto(`${BASE}/grupos/${g}/gasto/${rent}`);
  check(await sees(eng, 'It repeats every month.'), 'en inglés, también el historial');
  await look(eng, 'ingles', button(eng, 'Stop repeating'));

  for (const x of [a, p, wide, small, eng])
    check(!x.errors.length, `sin errores de JavaScript ${x.errors.join(' | ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLOS` : '\nTODO BIEN');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
