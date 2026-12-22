// La app en inglés, después de galeria.cjs: ninguna pantalla puede enseñar importes a la española
// («12,50», «12,50 €», «42 %»), y lo que se escribe a la inglesa se guarda con los céntimos exactos.
const { chromium, BASE, SCREENS, TABS, audit, shot } = require('./lib.cjs');
const { devices } = require('playwright');
const { execSync } = require('child_process');
const q = (sql) => execSync(`PGPASSWORD=postgres psql -h localhost -U postgres rest -Atc "${sql}"`).toString().trim();
// Concepto único: se puede repetir sobre la misma base.
const CONCEPT = `Christmas flights ${Date.now() % 100000}`;
let fails = 0;
function check(ok, what) {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails++;
}
// Coma con dos cifras, símbolo detrás del número o espacio antes de %.
const SPANISH = /\d,\d{2}(?!\d)|\d[ \u00a0\u202f]?€|\d[ \u00a0\u202f]%/g;

async function visit(p, url, name) {
  await p.goto(url);
  await p.waitForTimeout(3000);
  await shot(p, name);
  // Texto visible y también valores, ejemplos de los campos y etiquetas del lector de pantalla.
  const all = await p.evaluate(() =>
    [
      document.body.innerText,
      ...[...document.querySelectorAll('input,textarea')].flatMap((i) => [i.value, i.placeholder]),
      ...[...document.querySelectorAll('[aria-label]')].map((i) => i.getAttribute('aria-label')),
    ].join('\n'),
  );
  check(!/Something went wrong/.test(all) && all.trim().length > 40, `${name}: carga con contenido`);
  const bad = [...new Set(all.match(SPANISH) || [])];
  check(bad.length === 0, `${name}: sin importes a la española` + (bad.length ? ' → ' + JSON.stringify(bad) : ''));
  const v = await audit(p);
  check(v.length === 0, `${name}: accesibilidad AA` + (v.length ? ' → ' + v.map((x) => x.id).join(', ') : ''));
  return all;
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'en-GB', timezoneId: 'Europe/Madrid' });
  const errors = [];
  const newPage = async () => {
    const page = await ctx.newPage();
    page.label = 'en';
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
    return page;
  };
  const p = await newPage();
  try {
    await p.goto(BASE + '/acceso');
    await p.waitForTimeout(1500);
    await p.getByLabel('Email').first().fill('ana@prueba.es');
    await p.getByLabel('Password').first().fill('Contrasena-segura-1');
    await p.getByRole('button', { name: 'Sign in' }).last().click();
    await p.waitForTimeout(3500);
    const groupUrl = `${BASE}/grupos/${q("select id from groups where name='Piso Lavapiés'")}`;

    await p.goto(groupUrl + '/gasto/nuevo');
    await p.waitForTimeout(2500);
    await p.locator('input[aria-label="Amount"]').last().fill('1,234.50');
    await p.locator('input[aria-label="Description"]').last().fill(CONCEPT);
    await p.waitForTimeout(500);
    await shot(p, 'typed-amount');
    await p.getByRole('button', { name: 'Save expense' }).last().click();
    await p.waitForTimeout(2500);
    const cents = q(`select amount_cents from expenses where description='${CONCEPT}'`);
    check(cents === '123450', `«1,234.50» se guarda como 123450 céntimos (guardado: ${cents})`);

    const id = q(`select id from expenses where description='${CONCEPT}'`);
    const detail = await visit(p, `${groupUrl}/gasto/${id}`, 'gasto');
    check(detail.includes('€1,234.50'), 'el detalle enseña €1,234.50');
    // Tres pestañas a la vez con la misma sesión: el recorrido tarda un tercio.
    const all = [...SCREENS.map(([n, x]) => [n, groupUrl + x]), ...TABS.map(([n, x]) => [n, BASE + x])];
    await Promise.all(
      [0, 1, 2].map(async (k) => {
        const page = await newPage();
        for (const [name, url] of all.filter((_, i) => i % 3 === k)) await visit(page, url, name);
      }),
    );
    check(errors.length === 0, 'sin errores en la consola' + (errors.length ? ' → ' + errors[0] : ''));
  } catch (e) {
    fails++;
    console.log('FALLO', e.message.split('\n')[0]);
    await shot(p, 'fallo');
  }
  await b.close();
  console.log(fails ? `${fails} FALLAN` : 'TODO OK');
  process.exitCode = fails ? 1 : 0;
})();
