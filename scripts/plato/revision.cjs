/**
 * Revisión de la web con el plató, sin tocar el proyecto real:
 *   gesto     → juntar las mitades abre el gasto y no llama a `decidir_gasto`.
 *   viaje     → el círculo vuela de la lista al grupo, al gasto, al siguiente y de vuelta, y se posa.
 *   reparto   → arrastrar la línea reparte y las dos partes suman el gasto al céntimo.
 *   extremos  → pantallas pequeñas, nombres largos, importes grandes, modo discreto y movimiento reducido.
 *   axe       → WCAG 2.1 A/AA y desborde a 320 px en todas las capturas, en claro y oscuro.
 * Uso: node scripts/plato/servidor.mjs <web exportada> &
 *      node scripts/plato/revision.cjs <gesto|viaje|reparto|extremos|axe> [carpeta o capturas,separadas,por,comas]
 * Necesita `playwright` y, para axe, `axe-core` (valen en NODE_PATH). Termina con código 1 si algo falla.
 */
const { mkdirSync, readFileSync } = require('fs');
const { join } = require('path');

const { chromium } = require('playwright');

const { bank, session, SHOTS, URL_ } = require('./capturas.cjs');

const run = Date.now();
let failed = false;
const fail = (...a) => {
  failed = true;
  console.log(...a);
};

async function open(browser, key, scene, { anon, discreet, env, ...options }) {
  const ctx = await browser.newContext({ locale: 'es-ES', ...options });
  await ctx.addInitScript(
    ([s, e, a, d]) => {
      for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v);
      if (!a) localStorage.setItem('sb-localhost-auth-token', s);
      if (d) localStorage.setItem('easycounts.discreet', '1');
    },
    [JSON.stringify(session), env ?? {}, !!anon, !!discreet],
  );
  // Cada visita con su copia de los datos: si no, un gasto ya aceptado cambia la siguiente.
  await ctx.addCookies([{ name: 'plato', value: `${run}-${key}.${scene ?? 'pendiente'}`, url: URL_ }]);
  return { ctx, page: await ctx.newPage() };
}

const parallel = (jobs, n, fn) =>
  Promise.all(
    Array.from({ length: n }, async () => {
      for (let job; (job = jobs.shift());) await fn(job);
    }),
  );
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

async function gesto(browser) {
  const { page } = await open(browser, 'gesto', 'pendiente', { viewport: { width: 390, height: 844 } });
  const calls = [];
  page.on('request', (r) => r.url().includes('/rpc/') && calls.push(r.url().split('/rpc/')[1]));
  await page.goto(`${URL_}/grupos/piso`);
  await page.waitForTimeout(2000);
  await page.mouse.move(195, 260);
  await page.mouse.down();
  for (let y = 260; y <= 420; y += 8) {
    await page.mouse.move(195, y);
    await page.waitForTimeout(12);
  }
  await page.mouse.up();
  await page.waitForTimeout(1500);
  if (!page.url().endsWith('/gasto/mercado')) fail('El gesto no abre el gasto:', page.url());
  if (calls.includes('decidir_gasto')) fail('El gesto ha decidido el gasto');
  console.log('gesto:', page.url(), [...new Set(calls)].join(', '));
}

/** El círculo viaja de la fila al grupo, al gasto y vuelve, y siempre acaba en su sitio. */
async function viaje(browser) {
  const { page } = await open(browser, 'viaje', 'cadena', { viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => fail('Error de página:', e.message));
  const press = (name) => page.getByRole('button', { name }).filter({ visible: true }).first().click();
  // Durante el viaje hay una capa por encima con el círculo; al posarse, se retira.
  const flying = () => page.evaluate(() => !!document.querySelector('[data-testid="flight"]'));
  const leg = async (name, end) => {
    await press(name);
    const left = await page.waitForSelector('[data-testid="flight"]', { state: 'attached', timeout: 1000 }).then(
      () => true,
      () => false,
    );
    await page.waitForTimeout(1200);
    if (!left) fail(`Sin viaje al pulsar ${name}`);
    if (await flying()) fail(`El viaje de ${name} no termina`);
    if (new URL(page.url()).pathname !== end) fail(`${name} lleva a ${page.url()}`);
  };
  await page.goto(URL_);
  await page.waitForTimeout(2000);
  await leg(/Piso/, '/grupos/piso');
  await leg(/decidir/, '/grupos/piso/gasto/mercado');
  await press('Aceptar');
  await page.waitForTimeout(1000);
  await leg(/Siguiente/, '/grupos/piso/gasto/cena');
  await leg('Atrás', '/grupos/piso');
  await leg('Atrás', '/');
  console.log('viaje: 5 tramos');
}

/** La línea del círculo reparte: con el dedo, con el teclado y de vuelta a partes iguales. */
async function reparto(browser) {
  const { page } = await open(browser, 'reparto', 'pendiente', { viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => fail('Error de página:', e.message));
  await page.goto(`${URL_}/grupos/piso/gasto/nuevo`);
  await page.waitForTimeout(1500);
  await page.keyboard.type('84,61');
  await page.waitForTimeout(700);
  const dial = page.getByRole('slider');
  const drag = async (dy) => {
    const r = await dial.boundingBox();
    const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) await page.mouse.move(x, y + (dy * i) / 20);
    await page.waitForTimeout(100);
    await page.mouse.up();
    await page.waitForTimeout(600);
  };
  // Las dos partes que lee la pantalla tienen que sumar el gasto, al céntimo.
  const read = async (what) => {
    const text = await dial.getAttribute('aria-valuetext');
    const cents = [...text.matchAll(/(\d+),(\d\d)\s?€/g)].map((m) => Number(m[1] + m[2]));
    if (cents.length !== 2 || cents[0] + cents[1] !== 8461) fail(`${what}: no suma 84,61 € →`, text);
    return text;
  };
  const even = await read('al escribir');
  await drag(90);
  const moved = await read('al arrastrar');
  if (moved === even) fail('Arrastrar la línea no cambia el reparto');
  await dial.focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(500);
  if ((await read('con el teclado')) === moved) fail('La flecha no cambia el reparto');
  await drag(-500);
  if (!/^1\s%/.test(await read('al tope'))) fail('El tope de arriba no es 1 %');
  console.log('reparto:', even, '→', moved);
}

async function extremos(browser, out = '/tmp/extremos') {
  mkdirSync(out, { recursive: true });
  const small = { viewport: { width: 320, height: 568 } };
  const phone = { viewport: { width: 390, height: 844 } };
  const jobs = [
    ['pequeno-bienvenida', '/bienvenida', { ...small, anon: true }],
    ['pequeno-grupo', '/grupos/piso', small],
    ['pequeno-aprobar', '/grupos/piso/gasto/mercado', small],
    ['largo-grupo', '/grupos/piso', phone, { long: true }],
    ['largo-aprobar', '/grupos/piso/gasto/mercado', phone, { long: true }],
    ['largo-saldos', '/grupos/piso/saldos', phone, { long: true, scene: 'liquidar' }],
    ['discreto-aprobar', '/grupos/piso/gasto/mercado', { ...phone, discreet: true }],
    ['discreto-saldos', '/grupos/piso/saldos', { ...phone, discreet: true }, { scene: 'liquidar' }],
    ['reducido-liquidar', '/grupos/piso/liquidar', { ...phone, reducedMotion: 'reduce' }, { scene: 'liquidar' }],
  ];
  await parallel(jobs, 3, async ([name, path, options, { long, scene } = {}]) => {
    const { ctx, page } = await open(browser, name, scene, options);
    if (long)
      await page.route('**/rest/v1/**', async (route) => {
        const response = await route.fetch();
        const body = (await response.text())
          .replaceAll('"Mercado"', '"Reparación de la caldera y revisión anual"')
          .replaceAll('"Piso Lavapiés"', '"Apartamento compartido de Lavapiés"')
          .replaceAll('"Lucía"', '"María Fernanda de los Ángeles"')
          .replace(/"(amount_cents|net_cents|paid_cents|owed_cents)":(-?\d+)/g, (_, k, v) => `"${k}":${v * 150}`);
        await route.fulfill({ response, body });
      });
    await page.goto(URL_ + path);
    await page.waitForTimeout(1700);
    const over = await overflow(page);
    if (over > 0) fail(name, 'desborda', over);
    await page.screenshot({ path: join(out, `${name}.png`) });
    await ctx.close();
  });
  console.log('extremos:', out);
}

async function axe(browser, only) {
  const source = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const names = only?.split(',');
  const jobs = SHOTS.filter(([n]) => !names || names.includes(n)).flatMap((s) => ['light', 'dark'].map((c) => [s, c]));
  const total = jobs.length;
  await parallel(jobs, 4, async ([[name, path, o = {}], colorScheme]) => {
    const { ctx, page } = await open(browser, `${colorScheme}-${name}`, o.scene, {
      viewport: { width: 320, height: 700 },
      colorScheme,
      reducedMotion: 'reduce',
      anon: o.anon,
      discreet: o.discreet,
      env: bank,
    });
    await page.goto(URL_ + path);
    await page.waitForTimeout(900);
    if (o.act) {
      await o.act(page).catch((e) => fail(name, colorScheme, e.message.split('\n')[0]));
      await page.waitForTimeout(600);
    }
    await page.addScriptTag({ content: source });
    const issues = await page.evaluate(async () =>
      (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map(
        (v) => `${v.id} x${v.nodes.length} ${v.nodes[0].html.slice(0, 140)}`,
      ),
    );
    const over = await overflow(page);
    if (over > 0) issues.push(`desborda ${over}`);
    if (issues.length) fail(name, colorScheme, issues.join('\n   '));
    await ctx.close();
  });
  console.log('axe:', total, 'revisiones');
}

async function main() {
  const [, , what, arg] = process.argv;
  const checks = { gesto, viaje, reparto, extremos, axe };
  if (!checks[what]) throw new Error('Di qué revisar: gesto, viaje, reparto, extremos o axe');
  const browser = await chromium.launch();
  await checks[what](browser, arg);
  await browser.close();
  process.exit(failed ? 1 : 0);
}

main();
