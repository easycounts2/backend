// Recorrido visual del alta sobre el plató: registro → película → primer grupo → invitar → permisos,
// en móvil, 320 px y oscuro; después, quien pide entrar y quien decide. Comprueba saltos de diseño, textos
// encimados, zonas táctiles y axe (WCAG 2.2 AA). Antes: plató en el 8098 (ver servidor.mjs).
// Uso: NODE_PATH=<donde esté playwright> CHROME=/usr/bin/google-chrome node scripts/plato/recorrido.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const U = 'http://localhost:8098';
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const OUT = process.env.SHOTS || '/tmp/plato-capturas';
fs.mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (n, c, x = '') => {
  if (!c) fallos++;
  console.log(c ? '  ok ' : '  FALLA', n, c ? '' : x);
};
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const ctx = async (scene, o = {}) => {
    const x = await b.newContext({
      viewport: { width: o.w || 390, height: o.h || 844 },
      locale: 'es-ES',
      reducedMotion: o.red ? 'reduce' : 'no-preference',
      colorScheme: o.dark ? 'dark' : 'light',
    });
    await x.addCookies([{ name: 'plato', value: 'f' + Math.random() + '.' + scene, url: U }]);
    const p = await x.newPage();
    p.on('pageerror', (e) => console.log('  ERR', e.message));
    p.S = (n) => p.screenshot({ path: `${OUT}/${o.k || ''}${n}.png` });
    return p;
  };
  const y = (l) => l.boundingBox().then((b) => b && Math.round(b.y));
  const ax = async (p, n) => {
    await p.evaluate(axe);
    const v = await p.evaluate(async () =>
      (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
        (v) => v.id + ' ' + v.nodes.map((n) => n.target.join(' ') + ' ' + n.html.slice(0, 120)).slice(0, 2),
      ),
    );
    const d = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok('axe ' + n, !v.length && d <= 0, v.join('|') + ' desborde ' + d);
  };
  const small = async (p, n) => {
    const v = await p.evaluate(() =>
      [...document.querySelectorAll('[role=button],[role=radio],[role=switch],[role=checkbox],button')]
        .map((e) => ({ t: e.getAttribute('aria-label') || e.textContent, r: e.getBoundingClientRect() }))
        .filter((x) => x.r.width && x.r.height < 43.5)
        .map((x) => x.t + ' ' + Math.round(x.r.height)),
    );
    ok('táctil ≥44 ' + n, !v.length, v.join(', '));
  };
  async function reg(p, name = 'Sergio') {
    await p.goto(U + '/registro');
    const i = p.locator('input');
    await i.first().waitFor();
    await p.waitForTimeout(500);
    await i.nth(0).fill(name);
    await i.nth(1).fill('s@example.com');
    await i.nth(2).fill('contrasena123');
    await p.getByRole('checkbox', { name: 'Tengo 18 años o más' }).click();
  }
  for (const o of [{ k: 'm-' }, { k: 's-', w: 320, h: 568 }, { k: 'o-', dark: 1 }]) {
    console.log('==', o.k);
    let p = await ctx('vacio', o);
    await p.goto(U + '/registro');
    const i = p.locator('input');
    await i.first().waitFor();
    await p.waitForTimeout(900);
    const B = p.getByRole('button', { name: 'Crear cuenta', exact: true });
    await p.S('r0');
    await ax(p, 'registro');
    await small(p, 'registro');
    const y0 = await y(B);
    await i.nth(1).fill('sergio@');
    await i.nth(2).fill('abc');
    await i.nth(0).focus();
    await p.waitForTimeout(400);
    const y1 = await y(B);
    ok('avisos sin empujar el botón', y0 === y1, `${y0}→${y1}`);
    await p.S('r1');
    ok('aviso email', (await p.getByText('no parece válido').count()) === 1);
    await i.nth(0).fill('Sergio');
    await i.nth(1).fill('s@example.com');
    await i.nth(2).fill('contrasena123');
    await p.getByRole('checkbox', { name: 'Tengo 18 años o más' }).click();
    await p.waitForTimeout(400);
    const t = Date.now();
    await B.click();
    const d = p.getByRole('dialog');
    for (const k of [1, 2, 3, 4, 5, 6, 7, 8]) await p.S('v' + k);
    await d.waitFor();
    await p.waitForTimeout(1000);
    await p.keyboard.press('Escape');
    await d.waitFor({ state: 'detached' });
    await p.waitForTimeout(500);
    await p.S('g1');
    await ax(p, 'con quién');
    await small(p, 'con quién');
    const dock = p.getByRole('button', { name: 'Continuar' });
    const d0 = await y(dock);
    await dock.click();
    ok('avisa si no elige', (await p.getByText('Elige con quién').count()) === 1);
    const c = () => p.getByLabel('Sergio', { exact: true }).first().boundingBox();
    const c0 = await c();
    await p.getByRole('radio', { name: 'Piso' }).click();
    await p.waitForTimeout(900);
    const c1 = await c();
    ok(
      'círculo quieto y botón quieto al elegir',
      Math.abs(c0.x - c1.x) < 1 && (await y(dock)) === d0,
      `${Math.round(c0.y)}→${Math.round(c1.y)}`,
    );
    await p.S('g2');
    await dock.click();
    await p.waitForTimeout(500);
    await p.S('g3');
    await ax(p, 'nombre');
    ok('sugerencia puesta', (await p.locator('input').inputValue()) === 'Nuestro piso');
    await p.getByRole('button', { name: 'Crear grupo' }).click();
    await p.waitForTimeout(1200);
    await p.S('g4');
    await ax(p, 'creado');
    const lap = await p.evaluate(() => {
      const t = [...document.querySelectorAll('div[dir=auto],h1,h2')]
        .filter(
          (e) =>
            e.children.length === 0 && e.textContent.trim() && e.checkVisibility() && !e.closest('[aria-hidden=true]'),
        )
        .map((e) => [e.textContent, e.getBoundingClientRect()])
        .filter(([, r]) => r.width && r.bottom < innerHeight - 90);
      const o = [];
      t.forEach(([a, r], i) =>
        t.slice(i + 1).forEach(([b, q]) => {
          if (r.left < q.right - 2 && q.left < r.right - 2 && r.top < q.bottom - 3 && q.top < r.bottom - 3)
            o.push(a + '×' + b);
        }),
      );
      return o;
    });
    ok('ningún texto encima de otro', !lap.length, lap.join(' | '));
    await p.getByRole('button', { name: 'Invitar ahora' }).click();
    await p.waitForTimeout(1200);
    await p.S('i1');
    ok('en invitar', /invitar/.test(p.url()), p.url());
    await ax(p, 'invitar');
    await p.getByRole('button', { name: /Cambiar rol/ }).click();
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}/${o.k}i2.png` });
    await small(p, 'opciones');
    await p.getByRole('radio', { name: /Observador/ }).click();
    await p.getByRole('radio', { name: '1 día' }).click();
    await p.getByRole('switch').click();
    await p.waitForTimeout(300);
    ok(
      'la vista previa cambia',
      (await p.getByText('entras como observador').count()) === 1 &&
        (await p.getByText('tiene que aprobar tu entrada').count()) === 1,
    );
    await ax(p, 'opciones');
    await p.getByRole('button', { name: 'Crear enlace' }).click();
    await p.waitForTimeout(900);
    await p.S('i3');
    ok('enlace listo', (await p.getByText(/Enlace listo/).count()) === 1);
    ok('activo con aprobación', (await p.getByText(/con aprobación/).count()) === 1);
    await p.getByRole('button', { name: /^Anular/ }).click();
    await p.waitForTimeout(500);
    ok('anulado', (await p.getByText('Enlace anulado').count()) === 1);
    await p.goto(U + '/');
    await p.waitForTimeout(1500);
    await p.S('c1');
    ok('permisos tras el grupo', (await p.getByText('Dos permisos').count()) === 1);
    await ax(p, 'grupos con permisos');
    ok(
      'nada guardado antes',
      !(await p.evaluate(() => Object.keys(localStorage).some((k) => /analytics\.(queue|install)/.test(k)))),
    );
    await p.getByRole('button', { name: 'No, gracias' }).click();
    await p.waitForTimeout(400);
    ok('se va', (await p.getByText('Dos permisos').count()) === 0);
    await p.context().close();
  }
  console.log('== segunda persona');
  let p = await ctx('invitado', { k: 'j-' });
  await reg(p);
  await p.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await p.waitForTimeout(2500);
  await p.goto(U + '/unirse/ejemploPlatoIQgudkid6XdHlZTlNhmv1p0001');
  await p.waitForTimeout(1500);
  await p.S('1');
  await ax(p, 'unirse');
  await p.getByRole('button', { name: 'Pedir entrar' }).click();
  await p.waitForTimeout(500);
  await p.S('2');
  ok('espera', (await p.getByText('Petición enviada').count()) === 1);
  await p.evaluate(() =>
    fetch('/rest/v1/rpc/decidir_entrada', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ p_request: 'mia', p_accept: true }),
    }),
  );
  ok(
    'entra sola',
    await p
      .getByText('Ya estás dentro')
      .waitFor({ timeout: 6000 })
      .then(
        () => true,
        () => false,
      ),
  );
  await p.waitForTimeout(2500);
  await p.S('3');
  ok('ve el grupo', (await p.getByText('Los peques').count()) >= 1);
  console.log('== quien administra');
  p = await ctx('peticion', { k: 'a-' });
  await reg(p);
  await p.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await p.waitForTimeout(2500);
  await p.goto(U + '/grupos/leo');
  await p.waitForTimeout(2000);
  await p.screenshot({ path: OUT + '/a-1.png', fullPage: true });
  await p.getByText('Carmen quiere entrar').first().scrollIntoViewIfNeeded();
  await p.S('2');
  await ax(p, 'petición');
  await p.getByRole('button', { name: 'Dejar entrar' }).click();
  await p.waitForTimeout(900);
  ok('entra', (await p.getByText('Carmen ya está en el grupo').count()) === 1);

  console.log('== sin conexión');
  p = await ctx('vacio', { k: 'n-' });
  await reg(p);
  await p.context().setOffline(true);
  await p.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await p.waitForTimeout(1500);
  await p.S('1');
  ok(
    'explica el fallo y conserva lo escrito',
    (await p.getByText('Sin conexión con el servidor').count()) === 1 &&
      (await p.locator('input').nth(1).inputValue()) === 's@example.com',
  );
  ok('ni película ni círculo suelto', (await p.getByRole('dialog').count()) === 0);
  await p.context().setOffline(false);
  await p.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await p.getByRole('dialog').waitFor();
  ok('al volver la conexión, entra', true);
  console.log('== texto al 200 %');
  for (const r of ['/registro']) {
    p = await ctx('vacio', { k: 'z-', w: 390 });
    await p.goto(U + r);
    await p.locator('input').first().waitFor();
    await p.evaluate(() => {
      document.querySelectorAll('div[dir=auto],input').forEach((e) => {
        const c = getComputedStyle(e);
        e.style.fontSize = parseFloat(c.fontSize) * 2 + 'px';
        e.style.lineHeight = parseFloat(c.lineHeight) * 2 + 'px';
      });
    });
    await p.waitForTimeout(300);
    await p.screenshot({ path: OUT + '/z-1.png', fullPage: true });
    ok('sin desborde lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await b.close();
  console.log(fallos ? `${fallos} FALLAN` : 'TODO OK');
  process.exitCode = fallos ? 1 : 0;
})().catch((e) => {
  console.log('FALLO', e.message.slice(0, 600));
  process.exit(1);
});
