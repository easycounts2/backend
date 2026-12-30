// Mala conexión: el servidor guarda y la respuesta no llega. Un gasto sigue siendo uno y aceptar cuenta una vez.
// Se lanza después de pagos.cjs (ver run.sh); usa las cuentas de Ana y Bruno que deja flow.cjs.
const { chromium, devices, BASE } = require('./lib.cjs');
const { execSync } = require('child_process');

const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};
const q = (sql) =>
  execSync('psql -h localhost -U postgres rest -At', { input: sql, env: { ...process.env, PGPASSWORD: 'postgres' } })
    .toString()
    .trim();
const button = (p, name) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).last();

/** La primera petición llega al servidor, pero su respuesta se pierde por el camino. */
async function loseFirst(p, rpc) {
  let n = 0;
  await p.route(`**/rpc/${rpc}`, async (r) => {
    if (n++) return r.continue();
    await r.fetch();
    await r.abort('connectionreset');
  });
  return () => n;
}

(async () => {
  const b = await chromium.launch();
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [ana, bruno] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const g = q(`set request.jwt.claim.sub = '${ana}'; select public.crear_grupo('Mala red', 'viaje')`).split('\n').pop();
  q(`insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${bruno}', 'Bruno', 'member')`);
  const net = () =>
    q(
      `set request.jwt.claim.sub = '${ana}';
       select string_agg(net_cents::text, ' ' order by net_cents) from public.saldos_grupo('${g}')`,
    )
      .split('\n')
      .pop();
  const spent = () =>
    q(`select count(*) || ' de ' || coalesce(sum(amount_cents), 0) from expenses where group_id = '${g}'`);
  const enter = async (email) => {
    const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    const p = await ctx.newPage();
    await p.goto(BASE + '/acceso');
    await p.getByLabel('Correo').first().fill(email);
    await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
    await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
    await p.waitForURL((u) => !u.pathname.includes('acceso'));
    return p;
  };

  const a = await enter('ana@prueba.es');
  await a.goto(`${BASE}/grupos/${g}/gasto/nuevo`);
  await a.locator('input[aria-label="Importe"]').last().fill('33,35');
  await a.locator('input[aria-label="Concepto"]').last().fill('Peaje');
  const sentSpend = await loseFirst(a, 'guardar_gasto');
  await button(a, 'Guardar gasto').dblclick();
  await a.waitForTimeout(2500);
  check(spent() === '1 de 3335', `doble toque y respuesta perdida: el servidor tiene un gasto (${spent()})`);
  // Al volver la red, el móvil lo envía otra vez por su cuenta: con la misma clave.
  await a.goto(`${BASE}/grupos/${g}`);
  for (let i = 0; i < 20 && sentSpend() < 2; i++) await a.waitForTimeout(500);
  await a.waitForTimeout(1500);
  check(sentSpend() >= 2, `el móvil lo reenvía solo (${sentSpend()} envíos)`);
  check(spent() === '1 de 3335', `y sigue siendo un solo gasto de 33,35 € (${spent()})`);
  check(net() === '0 0', `no cuenta para nadie hasta que Bruno lo acepte (${net()})`);

  const p = await enter('bruno@prueba.es');
  const id = q(`select id from expenses where group_id = '${g}'`);
  await p.goto(`${BASE}/grupos/${g}/gasto/${id}`);
  await button(p, 'Aceptar').waitFor();
  const sentYes = await loseFirst(p, 'decidir_gasto*');
  await button(p, 'Aceptar').click();
  await p.waitForTimeout(2500);
  check(net() === '-1667 1667' || net() === '-1668 1668', `aceptado aunque Bruno no lo sepa (${net()})`);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/red-mala-aceptar.png` });
  check(
    !(await button(p, 'Aceptar')
      .isVisible()
      .catch(() => false)),
    `la pantalla se pone al día y no vuelve a pedirle que acepte (${sentYes()} envío)`,
  );
  check(
    (await p
      .getByText(/Sin conexión/)
      .filter({ visible: true })
      .count()) === 0,
    'y no dice que ha fallado algo que sí se guardó',
  );
  await p.goto(`${BASE}/grupos/${g}/gasto/${id}`);
  await p.waitForTimeout(2500);
  check(
    !(await button(p, 'Aceptar')
      .isVisible()
      .catch(() => false)),
    'al volver a entrar ya consta como aceptado',
  );

  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});
