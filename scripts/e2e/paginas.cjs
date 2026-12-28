// Páginas públicas para buscadores: se leen sin código, la calculadora cuadra, y la lista solo sale si está abierta.
const { chromium, devices, BASE, audit } = require('./lib.cjs');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};
const q = (sql) =>
  execSync('psql -h localhost -U postgres rest -At', { input: sql, env: { ...process.env, PGPASSWORD: 'postgres' } })
    .toString()
    .trim();
const abrir = (si) => q(`update private.estado set valor = '{"abierta": ${si}}' where clave = 'lista_lanzamiento'`);
const centimos = async (p) =>
  (await p.locator('[data-importe]').allInnerTexts()).map((t) => Number(t.replace(/[^\d]/g, '')));

(async () => {
  const { PAGINAS } = await import(path.resolve('scripts/paginas/contenido.mjs'));
  const b = await chromium.launch();
  abrir(false);

  const solo = await (await b.newContext({ javaScriptEnabled: false })).newPage();
  const titulos = new Set();
  for (const x of PAGINAS) {
    await solo.goto(`${BASE}/${x.ruta}`);
    const h1 = await solo.locator('h1').innerText();
    titulos.add(await solo.title());
    const suma = (await centimos(solo)).reduce((a, c) => a + c, 0);
    check(h1 === x.h1 && suma === Math.round(x.reparto.total * 100), `${x.ruta}: se lee sin código y el ejemplo suma`);
  }
  check(titulos.size === PAGINAS.length, 'cada página tiene su título');
  const mapa = fs.readFileSync(path.join(process.env.DIST || '/tmp/e2e/dist', 'sitemap.xml'), 'utf8');
  check(
    PAGINAS.every((x) => mapa.includes(`/${x.ruta}<`)),
    'todas están en sitemap.xml',
  );

  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES' });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('console', (m) => /Content Security Policy/i.test(m.text()) && errores.push(m.text().slice(0, 200)));
  for (const x of PAGINAS) {
    await p.goto(`${BASE}/${x.ruta}`);
    const mal = await audit(p);
    check(!mal.length, `${x.ruta}: accesible y sin desborde ${mal.length ? JSON.stringify(mal).slice(0, 300) : ''}`);
    for (const a of await p.locator('a[href^="/"]').evaluateAll((l) => l.map((e) => e.getAttribute('href'))))
      if ((await p.request.get(BASE + a)).status() !== 200) check(false, `${x.ruta}: enlace roto ${a}`);
  }

  await p.goto(`${BASE}/guias/alternativa-a-splitwise`);
  await p.locator('[data-total]').fill('100');
  check((await centimos(p)).join() === '3334,3333,3333', '100 € entre tres: 33,34 + 33,33 + 33,33');
  await p.locator('[data-total]').fill('1.234,56');
  check((await centimos(p)).reduce((a, c) => a + c, 0) === 123456, 'entiende 1.234,56');
  await p.locator('[data-total]').fill('abc');
  check(/Escribe números/.test(await p.locator('[data-aviso]').innerText()), 'avisa si no es un número');
  check(await p.locator('[data-lista]').isHidden(), 'con la lista cerrada no hay formulario');

  abrir(true);
  await p.goto(`${BASE}/para/coparentalidad`);
  await p.locator('[data-lista]').waitFor({ state: 'visible' });
  check(!(await audit(p)).length, 'formulario accesible');
  await p.getByLabel('Tu correo').fill('prueba-lista@example.com');
  await p.getByRole('checkbox').check();
  await p.getByRole('button', { name: 'Avisadme' }).click();
  await p.getByText('Apuntado.').waitFor();
  check(
    q(`select use_case || wants_place from private.launch_waitlist where email = 'prueba-lista@example.com'`) ===
      'coparentalidadtrue',
    'queda apuntado con su caso y su plaza',
  );
  await p.getByRole('button', { name: 'Quitar mi correo de la lista' }).click();
  await p.getByText('ya no está').waitFor();
  check(q('select count(*) from private.launch_waitlist') === '0', 'quitar borra la fila');
  abrir(false);

  check(!errores.length, `sin errores ni bloqueos ${errores.join(' · ')}`);
  await b.close();
  if (fails.length) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
