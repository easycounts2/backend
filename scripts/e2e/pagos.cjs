// Un pago se apunta una sola vez aunque la respuesta se pierda, se vuelva atrás y se repita.
// Se lanza después de dinero.cjs (ver run.sh); usa las cuentas de Ana y Bruno que deja flow.cjs.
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

(async () => {
  const b = await chromium.launch();
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [ana, bruno] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const g = q(`set request.jwt.claim.sub = '${ana}'; select public.crear_grupo('Pagos', 'pareja')`).split('\n').pop();
  q(`insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${bruno}', 'Bruno', 'member');
     update groups set auto_accept = true where id = '${g}';
     insert into group_agreements (group_id, member_id, kind, terms)
     select group_id, id, 'rules', private.group_terms(group_id) from group_members where group_id = '${g}'`);
  const m = (u) => q(`select id from group_members where group_id = '${g}' and user_id = '${u}'`);
  // Bruno debe 80 €: cabe pagar 26,75 € dos veces por error.
  q(`set request.jwt.claim.sub = '${ana}'; select public.guardar_gasto('${g}', 'Compra', 8000,
     '[{"member_id":"${m(ana)}","amount_cents":8000}]', '[{"member_id":"${m(bruno)}","amount_cents":8000}]', 'exact')`);

  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  const p = await ctx.newPage();
  await p.goto(BASE + '/acceso');
  await p.getByLabel('Correo').first().fill('bruno@prueba.es');
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));

  const pays = () =>
    q(
      `select count(*) || ' de ' || coalesce(sum(amount_cents), 0) from settlements where group_id = '${g}' and voided_at is null`,
    );
  await p.goto(`${BASE}/grupos/${g}/liquidar`);
  await p
    .getByLabel(/Importe/)
    .filter({ visible: true })
    .first()
    .fill('26,75');
  await button(p, 'Revisar').click();

  // El servidor apunta el pago, pero la respuesta no llega nunca al móvil.
  let lost = 0;
  await p.route('**/rpc/registrar_liquidacion', async (r) => {
    if (lost++) return r.continue();
    await r.fetch();
    await r.abort('connectionreset');
  });
  await button(p, 'Sí, registrar').click();
  await p.waitForTimeout(1500);
  check(pays() === '1 de 2675', `el servidor lo apuntó aunque el móvil no lo sepa (${pays()})`);
  // La persona no se fía: vuelve atrás, lo revisa otra vez y confirma.
  await button(p, 'Corregir').click();
  await button(p, 'Revisar').click();
  await button(p, 'Sí, registrar').dblclick();
  await p.waitForTimeout(2500);
  check(pays() === '1 de 2675', `atrás, revisar y confirmar otra vez: un solo pago de 26,75 € (${pays()})`);

  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});
