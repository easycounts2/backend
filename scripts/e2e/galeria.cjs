// Galería de pantallas con datos: tras el recorrido de dos personas (flow.cjs), Ana y Bruno
// añaden gastos variados y se captura cada pantalla del grupo en móvil y escritorio.
// Falla si alguna pantalla enseña «Algo ha fallado», se queda cargando o da errores de consola.
// Se lanza con GALERIA=1 scripts/e2e/run.sh.
const { chromium, BASE, SCREENS, TABS, audit, shot, text } = require('./lib.cjs');
const { devices } = require('playwright');
const { execSync } = require('child_process');
const a11y = {};
const q = (sql) => execSync(`PGPASSWORD=postgres psql -h localhost -U postgres rest -Atc "${sql}"`).toString().trim();
const fails = [];
function check(ok, what) {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
}

async function open(browser, label, email, desktop) {
  const profile = desktop
    ? { viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 }
    : { ...devices['iPhone 13'] };
  const ctx = await browser.newContext({
    ...profile,
    locale: process.env.LOCALE || 'es-ES',
    timezoneId: 'Europe/Madrid',
    colorScheme: process.env.SCHEME === 'dark' ? 'dark' : 'light',
  });
  const p = await ctx.newPage();
  p.label = label;
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && p.errors.push('console: ' + m.text().slice(0, 200)));
  await p.goto(BASE + '/acceso');
  await p.waitForTimeout(1500);
  await p.getByLabel('Correo').first().fill(email);
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForTimeout(3500);
  check(
    !p.url().includes('/primer-grupo'),
    `${label}: con un grupo ya creado, entrar no lleva a «Crear mi primer grupo»`,
  );
  return p;
}

async function addExpense(p, groupUrl, amount, concept) {
  await p.goto(groupUrl + '/gasto/nuevo');
  await p.waitForTimeout(2500);
  await p.locator('input[aria-label="Importe"]').last().fill(amount);
  await p.locator('input[aria-label="Concepto"]').last().fill(concept);
  await p.getByRole('button', { name: 'Guardar gasto' }).last().click();
  await p.waitForTimeout(2500);
}

async function visit(p, url, name) {
  await p.goto(url);
  await p.waitForTimeout(3000);
  await shot(p, name);
  const body = await text(p);
  check(!/Algo ha fallado/.test(body), `${p.label} · ${name}: sin «Algo ha fallado»`);
  check(body.replace(/\|/g, '').trim().length > 40, `${p.label} · ${name}: la pantalla tiene contenido`);
  // Accesibilidad: axe-core con WCAG 2.0/2.1 A y AA, y reflujo sin barra horizontal.
  const v = await audit(p);
  a11y[`${p.label} · ${name}`] = v;
  check(
    v.length === 0,
    `${p.label} · ${name}: accesibilidad AA sin incidencias` + (v.length ? ' → ' + v.map((x) => x.id).join(', ') : ''),
  );
}

(async () => {
  const b = await chromium.launch();
  const groupId = q("select id from groups where name='Piso Lavapiés'");
  const groupUrl = `${BASE}/grupos/${groupId}`;
  const ana = await open(b, 'ana-movil', 'ana@prueba.es', false);
  const bruno = await open(b, 'bruno-movil', 'bruno@prueba.es', false);
  try {
    await addExpense(ana, groupUrl, '64,30', 'Luz de diciembre');
    await addExpense(ana, groupUrl, '35', 'Internet');
    await addExpense(bruno, groupUrl, '42,50', 'Cena de Navidad');
    // Bruno acepta la luz; deja Internet pendiente. Ana deja la cena pendiente.
    const luz = q("select id from expenses where description='Luz de diciembre'");
    await bruno.goto(`${groupUrl}/gasto/${luz}`);
    await bruno.waitForTimeout(2500);
    await bruno.getByRole('button', { name: 'Aceptar', exact: true }).last().click();
    await bruno.waitForTimeout(2500);
    const cena = q("select id from expenses where description='Cena de Navidad'");

    for (const desktop of [false, true]) {
      const p = desktop ? await open(b, 'ana-escritorio', 'ana@prueba.es', true) : ana;
      for (const [name, path] of SCREENS) await visit(p, groupUrl + path, name);
      await visit(p, `${groupUrl}/gasto/${cena}`, 'gasto-por-decidir');
      await visit(p, `${groupUrl}/gasto/${luz}`, 'gasto-aceptado');
      for (const [name, path] of TABS) await visit(p, BASE + path, name);
      // Sin historial (recarga, enlace, web instalada) tiene que haber una flecha para salir.
      await p.goto(groupUrl + '/saldos');
      await p.waitForTimeout(3000);
      await p.getByRole('button', { name: 'Atrás', exact: true }).last().click();
      await p.waitForTimeout(2500);
      check(p.url().replace(/\/$/, '') === groupUrl, `${p.label}: la flecha desde Saldos recargado lleva al grupo`);
      await p.getByRole('button', { name: 'Atrás', exact: true }).last().click();
      await p.waitForTimeout(2500);
      check(new URL(p.url()).pathname === '/', `${p.label}: la flecha desde el grupo recargado lleva a Tus grupos`);
      check(
        p.errors.length === 0,
        `${p.label}: sin errores en la consola` + (p.errors.length ? ' → ' + p.errors[0] : ''),
      );
    }
  } catch (e) {
    fails.push('paso interrumpido: ' + e.message.split('\n')[0]);
    console.log('FALLO', e.message.split('\n')[0]);
    await shot(ana, 'fallo');
  }
  require('fs').writeFileSync((process.env.SHOTS || '/tmp/e2e/shots') + '/a11y.json', JSON.stringify(a11y, null, 1));
  await b.close();
  console.log(fails.length ? `${fails.length} FALLAN` : 'TODO OK');
  process.exitCode = fails.length ? 1 : 0;
})();
