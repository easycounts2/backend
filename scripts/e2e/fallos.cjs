// Si una pantalla se cae, la persona puede seguir y el servidor se entera, sin saber de quién ni de qué gasto.
// Usa la cuenta de Ana y el grupo que deja flow.cjs.
const { execSync } = require('child_process');
const { chromium, devices, BASE, audit, shot } = require('./lib.cjs');
const q = (sql) => execSync(`PGPASSWORD=postgres psql -h localhost -U postgres rest -Atc "${sql}"`).toString().trim();
const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};

(async () => {
  const b = await chromium.launch();
  const group = q(
    "select m.group_id from public.group_members m join auth.users u on u.id = m.user_id where u.email = 'ana@prueba.es' limit 1",
  );
  q('delete from private.app_errors');
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  const p = await ctx.newPage();
  p.label = 'movil';
  await p.goto(BASE + '/acceso');
  await p.getByLabel('Correo').first().fill('ana@prueba.es');
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.getByRole('tab').first().waitFor();
  // El fallo se provoca con una respuesta sin sentido del servidor: la app no lleva ningún botón para romperse.
  await p.route(/\/rest\/v1\/groups\?/, async (r) => {
    const res = await r.fetch();
    const roto = JSON.stringify(await res.json(), (k, v) => (k === 'name' ? { roto: true } : v));
    await r.fulfill({ response: res, body: roto });
  });
  let sent;
  p.on('request', (r) => {
    if (r.url().includes('/rpc/registrar_error')) sent = r.postData();
  });
  await p.goto(`${BASE}/grupos/${group}`);
  await p.getByText('Algo se ha roto en la app').first().waitFor();
  await shot(p, 'fallo');
  const row = q(
    "select tipo || '|' || pantalla || '|' || version || '|' || plataforma || '|' || veces || '|' || (sitio <> '?') from private.app_errors",
  );
  check(
    /^Error\|\/grupos\/\[id\][^|]*\|[\d.]+\|web\|1\|true$/.test(row),
    `el servidor lo cuenta una vez, con pantalla y línea del código (${row})`,
  );
  check(
    !!sent && !sent.includes(group) && !/ana|prueba|roto/i.test(sent),
    'no viaja el grupo, la cuenta ni el mensaje',
  );
  const issues = await audit(p);
  check(!issues.length, `accesibilidad AA sin incidencias ${JSON.stringify(issues)}`);
  await p.unroute(/\/rest\/v1\/groups\?/);
  await p.getByRole('button', { name: 'Volver al inicio' }).click();
  await p.getByRole('tab').first().waitFor();
  check(true, 'se sale de la pantalla de error y la app sigue');
  await b.close();
  if (fails.length) process.exit(1);
})().catch((e) => {
  console.error('FALLA', e.message);
  process.exit(1);
});
