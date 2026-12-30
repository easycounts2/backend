const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:8124';
async function person(browser, name) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') page.errors.push('console: ' + m.text().slice(0, 200));
  });
  page.label = name;
  return page;
}
/** La casilla de la edad: sin ella no se crea ninguna cuenta. */
const adult = (page) => page.getByRole('checkbox', { name: 'Tengo 18 años o más' }).last();
let n = 0;
async function shot(page, name) {
  n++;
  const f = `${process.env.SHOTS || '/tmp/e2e/shots'}/${String(n).padStart(2, '0')}-${page.label}-${name}.png`;
  await page.waitForTimeout(600);
  await page.screenshot({ path: f });
  return f;
}
async function text(page) {
  return (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1500);
}
// Pantallas del grupo y pestañas que recorren galeria.cjs e ingles.cjs.
const SCREENS = [
  ['grupo', ''],
  ['gastos', '/gastos'],
  ['mas', '/mas'],
  ['saldos', '/saldos'],
  ['exportar', '/exportar'],
  ['estadisticas', '/estadisticas'],
  ['anual', '/anual'],
  ['ajustes', '/ajustes'],
  ['reglas', '/reglas'],
  ['acuerdo', '/acuerdo'],
  ['preaprobaciones', '/preaprobaciones'],
  ['presupuesto', '/presupuesto'],
  ['recurrentes', '/recurrentes'],
  ['informe', '/informe'],
  ['importar', '/importar'],
  ['invitar', '/invitar'],
  ['premium', '/premium'],
  ['liquidar', '/liquidar'],
  ['nuevo-gasto', '/gasto/nuevo'],
];
const TABS = [
  ['inicio', '/'],
  ['calendario', '/calendario'],
  ['finanzas', '/finanzas'],
  ['actividad', '/actividad'],
  ['movimientos', '/movimientos'],
  ['yo', '/perfil'],
  ['ajustes-cuenta', '/ajustes'],
  ['borrar-cuenta', '/perfil/borrar-cuenta'],
];

const axeSrc = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
// axe-core con WCAG 2.0/2.1 A y AA, más reflujo sin barra horizontal. Devuelve las incidencias.
async function audit(p) {
  await p.evaluate(axeSrc); // addScriptTag lo bloquea la política de contenido de la página
  const v = await p.evaluate(async () =>
    (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((x) => ({
      id: x.id,
      n: x.nodes.length,
      ex: x.nodes.slice(0, 2).map((y) => y.target.join(' ') + ' :: ' + (y.failureSummary || '').split('\n')[1]),
    })),
  );
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) v.push({ id: 'reflujo-horizontal', n: overflow, ex: [] });
  return v;
}
/** Las pestañas del menú fijo; la portada de un grupo tiene las suyas. */
const menu = (page) => page.getByRole('tablist', { name: 'Menú' }).getByRole('tab');
module.exports = { adult, menu, chromium, devices, BASE, SCREENS, TABS, audit, person, shot, text };
