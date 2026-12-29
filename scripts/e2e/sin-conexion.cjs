// Abrir la web sin conexión: con la sesión caducada, en una pantalla ya vista y en otra que no.
// Se lanza después de uso-diario.cjs (ver run.sh); usa la cuenta de Ana y sus grupos.
const { chromium, devices, BASE, audit } = require('./lib.cjs');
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
const sees = (p, t, timeout = 12000) =>
  p
    .getByText(t)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );

(async () => {
  const g = q(`select id from groups where name = 'Casa' order by created_at desc limit 1`);
  q(`update expenses set description = 'Alquiler' where group_id = '${g}' and description like 'Alquiler %'`);
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const look = async (name) => {
    await p.waitForTimeout(900);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/sinred-${name}.png` });
    const v = await audit(p);
    check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
  };

  // Como si ya hubiera una versión anterior y la película guardada.
  const [old, film] = ['easycounts-000000000000', 'easycounts-film'];
  await p.goto(BASE + '/manifest.webmanifest');
  await p.evaluate((names) => Promise.all(names.map((n) => caches.open(n))), [old, film]);

  await p.goto(BASE + '/acceso');
  await p.getByLabel('Correo').first().fill('ana@prueba.es');
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));
  await p.evaluate(() => navigator.serviceWorker.ready);
  const names = await p.evaluate(() => caches.keys());
  check(!names.includes(old) && names.includes(film), 'al activarse borra la versión anterior y deja la película');
  await p.goto(`${BASE}/unirse/${'t'.repeat(43)}`);
  await p.goto(`${BASE}/grupos/${g}`);
  check(await sees(p, 'Alquiler'), 'con red, el grupo se abre como siempre');
  await p.waitForTimeout(1500);

  const kept = await p.evaluate(async () => {
    const out = [];
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(r.url);
    return out;
  });
  check(
    kept.length > 4 && kept.every((u) => new URL(u).pathname === '/' || /\/(_expo\/static|assets)\//.test(u)),
    `lo guardado es solo la app: ${kept.length} archivos, ninguna dirección visitada ni datos`,
  );

  const expire = () =>
    p.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x));
      const s = JSON.parse(localStorage[k]);
      localStorage[k] = JSON.stringify({ ...s, expires_at: 1000 });
    });
  await expire();
  await ctx.setOffline(true);
  const t0 = Date.now();
  await p.reload();
  check(await sees(p, 'Alquiler'), 'sin red y con la sesión caducada, el grupo se abre con lo guardado');
  console.log(`     en ${Date.now() - t0} ms`);
  check(await sees(p, /Sin conexión/), 'y dice de cuándo son los datos');
  await look('grupo');
  await p.goto(BASE);
  check(await sees(p, 'Casa'), 'la lista de grupos también');
  await p.goto(`${BASE}/ayuda`);
  check(await sees(p, '¿easycounts mueve dinero?'), 'una página que no se había abierto también se abre');
  const med = await p.goto(`${BASE}/mediador/${'m'.repeat(43)}`).catch(() => null);
  check(!med, 'el enlace del mediador no se sirve desde la copia');
  await p.waitForTimeout(500); // Chrome termina de enseñar su página de error

  await p.goto(`${BASE}/grupos/${g}`);
  await sees(p, /Sin conexión/);
  q(`update expenses set description = 'Alquiler nuevo' where group_id = '${g}' and description = 'Alquiler'`);
  await ctx.setOffline(false);
  check(await sees(p, 'Alquiler nuevo', 40000), 'al volver la red se pone al día sin tocar nada');
  check(
    !(await p
      .getByText(/Sin conexión/)
      .filter({ visible: true })
      .count()),
    'y el aviso desaparece',
  );

  // Red muy lenta: a los 8 segundos se enseña la copia, y lo nuevo entra solo al llegar.
  q(`update expenses set description = 'Alquiler tarde' where group_id = '${g}' and description = 'Alquiler nuevo'`);
  await ctx.route('**/rest/v1/expenses?**', (r) => setTimeout(() => r.continue().catch(() => undefined), 11000));
  await p.reload();
  check(await sees(p, /Sin conexión/, 11000), 'con una red muy lenta se enseña lo guardado');
  check(await sees(p, 'Alquiler tarde', 20000), 'y lo nuevo entra solo cuando llega');
  await ctx.unroute('**/rest/v1/expenses?**');

  // Red que no responde (metro, wifi de hotel): el navegador cree que hay conexión.
  await expire();
  await ctx.route('http://localhost:9000/**', () => undefined);
  await p.reload();
  check(
    await sees(p, 'Tus grupos', 9000).then((ok) => ok || !p.url().includes('acceso')),
    'con la red colgada no echa a la persona',
  );

  await ctx.unrouteAll({ behavior: 'ignoreErrors' });
  await p.goto(`${BASE}/ajustes`);
  await sees(p, 'Cerrar sesión');
  await p.getByText('Cerrar sesión', { exact: true }).filter({ visible: true }).last().click();
  await p.waitForURL(/bienvenida|acceso|empezar/, { timeout: 15000 }).catch(() => undefined);
  await ctx.setOffline(true);
  await p.goto(`${BASE}/grupos/${g}`);
  check(!(await sees(p, /Alquiler/, 4000)), 'tras cerrar sesión, sin red no queda nada del grupo');

  check(!errors.length, `sin errores ${errors[0] ?? ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});
