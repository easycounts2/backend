/**
 * Revisión de la web con el plató, sin tocar el proyecto real:
 *   gesto     → alinear las barras abre el gasto y no llama a `decidir_gasto`.
 *   viaje     → el símbolo vuela de la lista al grupo, al gasto, al siguiente y de vuelta, y se posa.
 *   reparto   → mover el asa reparte y las dos partes suman el gasto al céntimo.
 *   extremos  → pantallas pequeñas, nombres largos, importes grandes, modo discreto y movimiento reducido.
 *   axe       → WCAG 2.1 A/AA y desborde a 320 px en todas las capturas, en claro y oscuro.
 *   volver    → la flecha está fija arriba en todas las pantallas interiores, también al final, y saca de ellas.
 *   borde     → la franja de la hora en iPhone sale lisa y del color de la pantalla (reglas de WebKit, no un iPhone).
 * Uso: node scripts/plato/servidor.mjs <web exportada> &
 *      node scripts/plato/revision.cjs <gesto|viaje|reparto|extremos|axe|volver|borde> [carpeta o capturas,separadas,por,comas]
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
  const bar = await page
    .getByRole('button', { name: /decidir/ })
    .first()
    .boundingBox();
  const [x, y] = [bar.x + bar.width / 2, bar.y + bar.height / 3];
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let dx = 0; dx <= 120; dx += 6) {
    await page.mouse.move(x - dx, y);
    await page.waitForTimeout(12);
  }
  await page.mouse.up();
  await page.waitForTimeout(1500);
  if (!page.url().endsWith('/gasto/mercado')) fail('El gesto no abre el gasto:', page.url());
  if (calls.includes('decidir_gasto')) fail('El gesto ha decidido el gasto');
  console.log('gesto:', page.url(), [...new Set(calls)].join(', '));
}

/** El símbolo viaja de la fila al grupo, al gasto y vuelve, y siempre acaba en su sitio. */
async function viaje(browser) {
  const { page } = await open(browser, 'viaje', 'cadena', { viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => fail('Error de página:', e.message));
  const press = (name) => page.getByRole('button', { name }).filter({ visible: true }).first().click();
  // Durante el viaje hay una capa por encima con el símbolo; al posarse, se retira.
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

/** El asa entre las dos barras reparte: con el dedo, con el teclado y de vuelta a partes iguales. */
async function reparto(browser) {
  const { page } = await open(browser, 'reparto', 'pendiente', { viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => fail('Error de página:', e.message));
  await page.goto(`${URL_}/grupos/piso/gasto/nuevo`);
  await page.waitForTimeout(1500);
  await page.keyboard.type('84,61');
  await page.getByRole('button', { name: 'Ajustar reparto' }).click();
  await page.waitForTimeout(700);
  await page.waitForTimeout(700);
  const dial = page.getByRole('slider');
  const drag = async (dx) => {
    const r = await dial.boundingBox();
    const now = Number(await dial.getAttribute('aria-valuenow')) / 100;
    const [x, y] = [r.x + 14 + (r.width - 28) * now, r.y + r.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) await page.mouse.move(x + (dx * i) / 20, y);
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
  await drag(60);
  const moved = await read('al arrastrar');
  if (moved === even) fail('Arrastrar el asa no cambia el reparto');
  await dial.focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(500);
  if ((await read('con el teclado')) === moved) fail('La flecha no cambia el reparto');
  await drag(-500);
  if (!/^1\s%/.test(await read('al tope'))) fail('El tope de la izquierda no es 1 %');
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

/**
 * iPhone (iOS 26+) difumina el borde de arriba de la web instalada salvo que a 4 px, en el centro, haya un
 * elemento fijo, a todo el ancho, de más de 10 px y con color opaco (WebKit, LocalFrameView::fixedContainerEdges).
 * Aquí se comprueban esas reglas, que el color sea el que se ve en pantalla y que no se coma ningún toque.
 */
async function borde(browser) {
  const phone = { viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true };
  const look = async (page, what) => {
    const edge = await page.evaluate(() => {
      const free = document.elementFromPoint(innerWidth / 2, 4);
      const all = document.createElement('style');
      all.textContent = '*{pointer-events:auto!important}';
      document.head.append(all);
      let el = document.elementFromPoint(innerWidth / 2, 4);
      all.remove();
      while (el && !/fixed|sticky/.test(getComputedStyle(el).position)) el = el.parentElement;
      if (!el) return null;
      const [r, c] = [el.getBoundingClientRect(), getComputedStyle(el)];
      const wide = r.width >= 0.9 * innerWidth && r.height > 10 && r.height < innerHeight / 2;
      return { ok: wide && +c.opacity >= 0.1, color: c.backgroundColor, blocks: free === el };
    });
    const png = (await page.screenshot({ clip: { x: 6, y: 1, width: 1, height: 1 }, scale: 'css' })).toString('base64');
    const seen = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
      g.drawImage(img, 0, 0);
      return `rgb(${[...g.getImageData(0, 0, 1, 1).data].slice(0, 3).join(', ')})`;
    }, png);
    if (!edge?.ok) return fail(what, 'sin elemento fijo arriba: iPhone difuminaría el borde');
    if (edge.blocks) fail(what, 'la franja se come los toques');
    if (edge.color !== seen) fail(what, `franja ${edge.color}, pantalla ${seen}`);
    return edge.color;
  };
  const jobs = SHOTS.flatMap((s) => ['light', 'dark'].map((c) => [s, c]));
  const total = jobs.length;
  await parallel(jobs, 4, async ([[name, path, o = {}], colorScheme]) => {
    const { ctx, page } = await open(browser, `borde-${colorScheme}-${name}`, o.scene, {
      ...phone,
      colorScheme,
      anon: o.anon,
      env: bank,
    });
    await page.goto(URL_ + path);
    await page.waitForTimeout(1200);
    await look(page, `${name} ${colorScheme}`);
    await ctx.close();
  });
  // Tema elegido en Ajustes distinto del del móvil: bien ya sin la app (JavaScript bloqueado) y al cambiarlo en vivo.
  for (const [mine, colorScheme] of [
    ['dark', 'light'],
    ['light', 'dark'],
  ]) {
    const { ctx, page } = await open(browser, `borde-${mine}`, 'pendiente', {
      ...phone,
      colorScheme,
      env: { ...bank, 'easycounts.theme': mine },
    });
    await page.route('**/*.js', (r) => r.abort());
    await page.goto(`${URL_}/ajustes`);
    const early = await look(page, `arranque ${mine}`);
    await page.unroute('**/*.js');
    await page.goto(`${URL_}/ajustes`);
    await page.waitForTimeout(1500);
    const late = await look(page, `perfil ${mine}`);
    if (early !== late) fail(`arranque ${mine}: ${early}, con la app ${late}`);
    await page.getByText(mine === 'dark' ? 'Claro' : 'Oscuro', { exact: true }).click();
    await page.waitForTimeout(500);
    if ((await look(page, `cambio desde ${mine}`)) === late) fail('Cambiar de tema no cambia la franja');
    await ctx.close();
  }
  // La salida rápida ocupa el borde: la franja toma su color y lo devuelve al quitarla.
  const { page } = await open(browser, 'borde-salida', 'pendiente', { ...phone, env: bank });
  await page.goto(`${URL_}/seguridad`);
  await page.waitForTimeout(1500);
  const before = await look(page, 'seguridad');
  await page.getByRole('switch').first().click();
  await page.waitForTimeout(500);
  if ((await look(page, 'salida rápida')) === before) fail('La franja no toma el color de la salida rápida');
  await page.getByRole('switch').first().click();
  await page.waitForTimeout(500);
  if ((await look(page, 'sin salida rápida')) !== before) fail('La franja no recupera su color');
  console.log('borde:', total, 'pantallas, tema elegido, cambio en vivo y salida rápida');
}

const INNER = [
  '/seguridad',
  '/verificar',
  '/legal/privacidad',
  '/legal/condiciones',
  '/empezar',
  '/grupos/nuevo',
  '/grupos/unirse',
  '/movimientos/conectar',
  '/movimientos/reglas',
  '/movimientos/compartir',
  '/ajustes',
  '/perfil/editar',
  '/perfil/contrasena',
  '/perfil/borrar-cuenta',
  '/grupos/piso',
  ...[
    'ajustes',
    'estadisticas',
    'exportar',
    'mas',
    'gasto/mercado',
    'gasto/nuevo',
    'importar',
    'informe',
    'invitar',
    'liquidar',
    'miembro/p-lucia',
    'preaprobaciones',
    'premium',
    'presupuesto',
    'recurrentes',
    'reglas',
    'saldos',
  ].map((r) => `/grupos/piso/${r}`),
];
const OUTSIDE = [
  '/demo',
  '/acceso',
  '/registro',
  '/recuperar',
  '/seguridad',
  '/verificar',
  '/unirse/ejemploPlatoIQgudkid6XdHlZTlNhmv1p0001',
];

async function volver(browser) {
  const jobs = [...INNER.map((r) => [r, false]), ...OUTSIDE.map((r) => [r, true])];
  const total = jobs.length;
  // Debajo puede quedar montada la pantalla anterior, con su flecha: vale la que se ve arriba.
  const arrow = async (page) => {
    for (const a of (await page.getByRole('button', { name: 'Atrás', exact: true }).all()).reverse()) {
      const box = await a.boundingBox();
      if (box && box.y >= 0 && box.y <= 40) return { a, box };
    }
    return null;
  };
  await parallel(jobs, 4, async ([route, anon]) => {
    const name = `volver ${anon ? 'sin cuenta ' : ''}${route}`;
    const { ctx, page } = await open(browser, name.replace(/\W/g, ''), anon ? 'invitado' : 'pendiente', {
      viewport: { width: 390, height: 700 },
      env: bank,
      anon,
    });
    await page.goto(URL_ + route);
    await page.waitForTimeout(2500);
    await page.mouse.move(195, 450);
    await page.mouse.wheel(0, 9000);
    await page.waitForTimeout(500);
    const up = await arrow(page);
    if (!up) fail(`${name}: sin flecha arriba`);
    else if (up.box.height < 44 || up.box.width < 44) fail(`${name}: flecha de ${up.box.width} × ${up.box.height}`);
    else {
      await up.a.click();
      await page.waitForTimeout(900);
      if (new URL(page.url()).pathname === route) fail(`${name}: la flecha no sale`);
    }
    await ctx.close();
  });
  // Con historial vuelve a la pantalla de la que se vino, no al inicio.
  for (const [from, link, to] of [
    ['/ajustes', 'Tu seguridad', '/seguridad'],
    ['/ajustes', 'Política de privacidad', '/legal/privacidad'],
    ['/grupos/piso/informe', 'Abrir la página de verificación', '/verificar'],
  ]) {
    const { ctx, page } = await open(browser, `vuelta${to.replace(/\W/g, '')}`, 'pendiente', {
      viewport: { width: 390, height: 700 },
      env: bank,
    });
    await page.goto(URL_ + from);
    await page.waitForTimeout(2000);
    await page.getByText(link).last().click({ timeout: 5000 });
    await page.waitForURL(`**${to}`);
    await page.waitForTimeout(600);
    await (await arrow(page))?.a.click();
    await page.waitForTimeout(900);
    const at = new URL(page.url()).pathname;
    if (at !== from) fail(`volver de ${to}: acaba en ${at}, no en ${from}`);
    await ctx.close();
  }
  console.log('volver:', total, 'pantallas y 3 idas y vueltas');
}

async function main() {
  const [, , what, arg] = process.argv;
  const checks = { gesto, viaje, reparto, extremos, axe, volver, borde };
  if (!checks[what]) throw new Error('Di qué revisar: gesto, viaje, reparto, extremos, axe, volver o borde');
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  await checks[what](browser, arg);
  await browser.close();
  process.exit(failed ? 1 : 0);
}

main();
