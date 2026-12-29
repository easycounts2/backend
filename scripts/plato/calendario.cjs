/**
 * El calendario de todos los grupos contra el plató, con el reloj en el 18/12: comprueba vistas, enlaces y filtros con
 * datos inventados y deja las capturas. Uso: node scripts/plato/calendario.cjs <carpeta> · FOTOS=0 solo comprueba.
 */
const { chromium } = require('playwright');
const { readFileSync, mkdirSync } = require('fs');
const { session, bank, URL_ } = require('./capturas.cjs');
const [, , out = '/tmp/calendario'] = process.argv;
const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SIZES = {
  movil: { width: 390, height: 844 },
  320: { width: 320, height: 640 },
  tableta: { width: 820, height: 1100 },
  escritorio: { width: 1280, height: 800 },
};
let failed = 0;
const check = (ok, what) => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok   ' : 'FALLA'} ${what}`);
};
let n = 0;
async function open(
  browser,
  path,
  { size = 'movil', theme = 'light', scene = 'calendario', discreet, still = true, prep } = {},
) {
  const ctx = await browser.newContext({
    viewport: SIZES[size],
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    colorScheme: theme,
    reducedMotion: still ? 'reduce' : 'no-preference',
    hasTouch: size !== 'escritorio',
  });
  await ctx.addInitScript(
    ([s, extra]) => {
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
      localStorage.setItem('sb-localhost-auth-token', s);
    },
    [JSON.stringify(session), { ...bank, ...(discreet ? { 'easycounts.discreet': '1' } : {}) }],
  );
  await ctx.addCookies([{ name: 'plato', value: `cal${(n += 1)}.${scene}`, url: URL_ }]);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-18T11:00:00+01:00'));
  page.on('pageerror', (e) => check(false, `error en ${path}: ${e.message}`));
  await prep?.(page);
  await page.goto(URL_ + path, { waitUntil: 'load' });
  await page
    .getByText(/^Calendario/)
    .first()
    .waitFor({ timeout: 20000 });
  return page;
}
const button = (p, name) => p.getByRole('button', { name });
const sees = (p, text) =>
  p
    .getByText(text)
    .first()
    .isVisible()
    .catch(() => false);
const query = (p) => new URL(p.url()).searchParams;

const TESTS = [
  async (b) => {
    const p = await open(b, '/calendario');
    await button(p, /^Hoy, viernes 18 de diciembre/).waitFor();
    check(true, 'abre en el mes y el día de hoy');
    await button(p, /^jueves 17 de diciembre/).click();
    await p.getByText('Compra de la semana').waitFor();
    check(query(p).get('dia') === '2026-12-17', 'tocar un día lo enseña y lo deja en la dirección');
    await p.reload();
    await p.getByText('Compra de la semana').waitFor();
    check(true, 'recargar vuelve al mismo día');
    await button(p, /^Compra de la semana/).click();
    await p.waitForURL(/\/grupos\/casa\/gasto\/casa-compra/);
    check(true, 'del día se entra en el gasto');
    await p.getByRole('link', { name: /^17\/12\/2026/ }).click();
    await p.waitForURL(/\/calendario\?.*dia=2026-12-17/);
    await button(p, /^Compra de la semana/)
      .last()
      .waitFor();
    check(true, 'la fecha del gasto lleva a su día');
    await p.goBack();
    await p.waitForURL(/\/gasto\/casa-compra/);
    await p.getByRole('link', { name: /^17\/12\/2026/ }).waitFor();
    await p.goBack();
    await p.waitForURL(/\/calendario/);
    check(query(p).get('dia') === '2026-12-17', 'atrás deshace el camino paso a paso');
    await button(p, /^martes 22 de diciembre/).click();
    check(await sees(p, /último día para decidir/), 'un plazo sale el día que vence');
    check(await sees(p, 'Internet'), 'un recibo fijo sale el día que llega');
    await button(p, /^jueves 10 de diciembre/).click();
    check(await sees(p, 'Pagaste a Lucía'), 'un pago mío sale en su día');
    check(!(await sees(p, /11,11/)), 'un pago entre otras dos personas no sale');
    await button(p, /^miércoles 2 de diciembre/).click();
    await button(p, /^Lo siguiente/).click();
    check(query(p).get('dia') === '2026-12-03', 'un día vacío lleva a lo siguiente');
  },
  async (b) => {
    const p = await open(b, '/calendario');
    await button(p, 'Filtrar').click();
    await p.getByRole('checkbox', { name: 'Cosas de Leo' }).click();
    await p.getByRole('checkbox', { name: 'Gastos' }).click();
    await button(p, /^Ver \d+ cosas?$/).click();
    check(query(p).get('grupos') === 'leo' && query(p).get('tipos') === 'gastos', 'los filtros van en la dirección');
    await button(p, /^jueves 10 de diciembre/).click();
    check((await sees(p, 'Libros')) && !(await sees(p, 'Cena japonesa')), 'con un grupo elegido no sale otro');
    // Leo en diciembre: 43,20 + 21,00 + 19,95. El dentista aún no está aceptado.
    check(await sees(p, /Lo tuyo: 84,15/), 'la suma es la de lo filtrado y solo lo aceptado');
    await p.reload();
    await button(p, /2 filtros/).click();
    check(await p.getByRole('checkbox', { name: 'Gastos' }).isChecked(), 'al recargar siguen puestos');
    await button(p, 'Quitar filtros').click();
    await button(p, /^Ver \d+ cosas?$/).click();
    check(await sees(p, 'Cena japonesa'), 'quitarlos lo devuelve todo');
  },
  async (b) => {
    const p = await open(b, '/calendario?dia=2026-12-16');
    await button(p, /^Zapatillas/).waitFor();
    check(await sees(p, 'Dentista'), 'lo personal y lo de los grupos, el mismo día');
    await button(p, 'Filtrar').click();
    await p.getByRole('checkbox', { name: 'Personal' }).click();
    check(!(await sees(p, 'Dentista')) && (await sees(p, 'Zapatillas')), '«Personal» deja solo lo tuyo');
    // 74,90 + 28,60 + 55,00 + 34,90 + 32,70 ya pasados; por llegar, móvil 15,00 y moto 216,00.
    check(await sees(p, 'Lo tuyo: 226,10 €'), 'suma tus gastos, sin restar ingresos');
    check(await sees(p, /Por llegar, 231/), 'y lo que falta va aparte');
    await p.getByRole('checkbox', { name: 'Ingresos' }).click();
    await button(p, 'Ver 2 cosas').click();
    await button(p, /^martes 1 de diciembre/).click();
    await button(p, /^Nómina/).click();
    await p.waitForURL(/\/finanzas\/apunte/);
    check(true, 'un apunte personal abre su ficha en Yo');
    const down = await open(b, '/calendario?dia=2026-12-16', {
      prep: (q) => q.route('**/rpc/mis_finanzas', (r) => r.fulfill({ status: 500, body: '{"message":"x"}' })),
    });
    await down.getByText(/No hemos podido leer lo personal/).waitFor();
    check(await sees(down, 'Dentista'), 'si lo personal falla, los grupos siguen y se avisa');
  },
  async (b) => {
    const p = await open(b, '/grupos/casa/calendario');
    await button(p, /^Ver el martes 22 de diciembre/).click();
    await p.waitForURL(/\/calendario\?.*dia=2026-12-22.*grupos=casa/);
    await button(p, /1 filtro/)
      .last()
      .waitFor();
    check(await p.getByText('Internet').last().isVisible(), 'el calendario de un grupo abre ese día, solo con lo suyo');
  },
  async (b) => {
    const p = await open(b, '/calendario?vista=semana&dia=2026-12-30');
    await p.getByText('28 dic – 3 ene').waitFor();
    check(await sees(p, 'Seguro de la casa'), 'la semana a caballo de dos años');
    await button(p, 'Semana anterior').click();
    await p.getByText('21–27 dic').waitFor();
    await button(p, 'Ver el miércoles 23 de diciembre, 1 cosa').click();
    await p.waitForURL(/vista=mes&dia=2026-12-23/);
    check(await sees(p, 'Luz'), 'de la semana se pasa al día en su mes');
  },
  async (b) => {
    const p = await open(b, '/calendario?vista=ano');
    await p.getByRole('heading', { name: '2026' }).waitFor();
    check((await button(p, /Lo tuyo|Nada/).count()) >= 12, 'el año enseña los doce meses');
    await button(p, /^Agosto/).click();
    await p.waitForURL(/vista=mes&dia=2026-08-01/);
    await button(p, /^jueves 20 de agosto/).click();
    check(await sees(p, 'Hotel en Roma'), 'un viaje archivado sigue en su fecha');
    await button(p, 'Ir a hoy').click();
    check(query(p).get('dia') === '2026-12-18', '«Hoy» vuelve');
    await p.goto(`${URL_}/calendario?dia=2025-12-05`);
    await button(p, 'Mes anterior').waitFor();
    check(await button(p, 'Mes anterior').isDisabled(), 'antes de lo primero apuntado no hay a dónde ir');
    await p.goto(`${URL_}/calendario?dia=2026-02-31&vista=hack&grupos=zz&tipos=x`);
    await button(p, /^Hoy, viernes 18/).waitFor();
    check(await button(p, 'Filtrar').isVisible(), 'una dirección inventada abre hoy, sin filtros');
  },
  async (b) => {
    const p = await open(b, '/calendario?dia=2026-12-14', { still: false });
    await button(p, /^lunes 14 de diciembre/).waitFor();
    check(await sees(p, /En otra divisa/), 'otra divisa va aparte, sin sumarse');
    const box = await button(p, /^miércoles 9 de diciembre/).boundingBox();
    const drag = async (dx) => {
      await p.mouse.move(box.x + 20, box.y + 20);
      await p.mouse.down();
      await p.mouse.move(box.x + 20 + dx, box.y + 22, { steps: 8 });
      await p.mouse.up();
    };
    await drag(-20);
    await p.waitForTimeout(300);
    check(query(p).get('dia') === '2026-12-14', 'un gesto corto no cambia de mes');
    await drag(-120);
    await p.getByText('Enero 2027').waitFor();
    check(query(p).get('dia') === '2027-01-14', 'deslizar pasa de mes, sin abrir ningún día');
  },
  async (b) => {
    const p = await open(b, '/calendario?dia=2026-12-12', { discreet: true });
    await button(p, /^sábado 12/).waitFor();
    await p.getByText('Cena del sábado').waitFor();
    check(!/\d,\d\d/.test(await p.locator('body').innerText()), 'en modo discreto no se ve ningún importe');
  },
  async (b) => {
    const p = await open(b, '/calendario', { scene: 'vacio' });
    await p.getByText('Aquí verás cada cosa en su día').waitFor();
    check(
      await button(p, 'Crear grupo')
        .first()
        .isVisible()
        .catch(() => false),
      'sin grupos, invita a crear uno',
    );
    const down = await open(b, '/calendario', {
      prep: (q) => q.route('**/rest/v1/groups*', (r) => r.fulfill({ status: 500, body: '{"message":"x"}' })),
    });
    await button(down, 'Reintentar').waitFor();
    await down.unroute('**/rest/v1/groups*');
    await button(down, 'Reintentar').click();
    await button(down, /^Hoy, viernes 18/).waitFor();
    check(true, 'si falla, se dice y reintentar funciona');
    const half = await open(b, '/calendario', {
      prep: (q) => q.route('**/rest/v1/expenses*eq.piso*', (r) => r.fulfill({ status: 500, body: '{"message":"x"}' })),
    });
    await half.getByText(/Falta algún grupo/).waitFor();
    check(true, 'si falla un grupo, salen los demás y se avisa');
  },
  async (b) => {
    for (const [path, theme] of [
      ['/calendario?dia=2026-12-17', 'light'],
      ['/calendario?dia=2026-12-17', 'dark'],
      ['/calendario?vista=semana', 'light'],
      ['/calendario?vista=ano', 'dark'],
    ]) {
      const p = await open(b, path, { theme });
      await p.waitForTimeout(900);
      if (path.endsWith('17')) await button(p, 'Filtrar').click();
      await p.waitForTimeout(300);
      await p.evaluate(axe);
      const bad = await p.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
          (v) => `${v.id} ×${v.nodes.length}: ${v.nodes[0].html.slice(0, 140)}`,
        ),
      );
      check(!bad.length, `accesibilidad ${theme} ${path} ${bad.join(' | ')}`);
    }
  },
];

const PHOTOS = [
  ['mes', '/calendario'],
  ['mes-dia', '/calendario?dia=2026-12-17'],
  ['mes-vacio', '/calendario?dia=2026-12-19'],
  ['semana', '/calendario?vista=semana'],
  ['ano', '/calendario?vista=ano'],
  ['grupo', '/grupos/casa/calendario'],
  ['gasto', '/grupos/casa/gasto/casa-cena'],
  ['filtros', '/calendario?grupos=casa,piso&tipos=recibos', (p) => button(p, /2 filtros|3 filtros/).click()],
];
async function photo(b, [name, path, act], size, theme) {
  const p = await open(b, path, { size, theme });
  await p.waitForTimeout(1200);
  await act?.(p);
  await p.waitForTimeout(300);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(wide <= 0, `${size} ${name}: cabe a lo ancho`);
  await p.screenshot({ path: `${out}/${size}-${theme === 'dark' ? 'oscuro-' : ''}${name}.png` });
  await p.context().close();
}

(async () => {
  mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ executablePath: process.env.CHROME });
  const jobs = TESTS.map(
    (fn, i) => () => fn(b).catch((e) => check(false, `recorrido ${i + 1}: ${e.message.split('\n')[0]}`)),
  );
  if (process.env.FOTOS !== '0')
    for (const shot of PHOTOS)
      for (const [size, theme] of [
        ['movil', 'light'],
        ['movil', 'dark'],
        ['320', 'light'],
        ['escritorio', 'light'],
      ])
        jobs.push(() =>
          photo(b, shot, size, theme).catch((e) => check(false, `${size}-${shot[0]}: ${e.message.split('\n')[0]}`)),
        );
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let j = jobs.shift(); j; j = jobs.shift()) await j();
    }),
  );
  await b.close();
  console.log(failed ? `${failed} fallos` : 'Calendario en verde');
  process.exit(failed ? 1 : 0);
})();
