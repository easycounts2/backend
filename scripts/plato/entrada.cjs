/* global Buffer, performance, requestAnimationFrame */
/**
 * Recorre la entrada entera contra el plató (ver servidor.mjs) y la graba: registro, portada, película,
 * cierre, primer grupo y reapertura desde Perfil. Imprime tiempos, fluidez, descargas y métricas.
 * Uso: node scripts/plato/entrada.cjs [wide]. Los fotogramas y la lista para ffmpeg quedan en /tmp/entrada.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const U = 'http://localhost:8098';
(async () => {
  const wide = process.argv[2] === 'wide';
  const b = await chromium.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  const dir = '/tmp/entrada' + (wide ? 'W' : '');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir);
  const ctx = await b.newContext({
    viewport: wide ? { width: 1280, height: 800 } : { width: 390, height: 844 },
    deviceScaleFactor: wide ? 1 : 2,
    locale: 'es-ES',
    hasTouch: !wide,
    isMobile: !wide,
  });
  await ctx.addCookies([{ name: 'plato', value: 'full' + Date.now() + '.vacio', url: U }]);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  p.on('console', (m) => m.type() == 'error' && console.log('con', m.text().slice(0, 300)));
  const ev = [];
  p.on('request', (r) => {
    if (/registrar_eventos/.test(r.url()))
      ev.push(...JSON.parse(r.postData()).p_events.map((e) => e.name + JSON.stringify(e.props)));
  });
  const film = [];
  p.on('response', (r) => {
    if (/pelicula/.test(r.url())) film.push([r.url().split('/').pop(), r.status()]);
  });
  await p.goto(U + '/registro');
  await p.waitForTimeout(800);
  const c = await ctx.newCDPSession(p);
  const fr = [];
  c.on('Page.screencastFrame', (f) => {
    fr.push([f.metadata.timestamp, Buffer.from(f.data, 'base64')]);
    c.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await c.send('Page.startScreencast', { format: 'jpeg', quality: 82 });
  const type = async (l, t) => {
    await p.getByLabel(l, { exact: true }).first().click();
    await p.keyboard.type(t, { delay: 45 });
  };
  await type('Nombre', 'Sergio');
  await type('Email', 'sergio@example.com');
  await type('Contraseña', 'Una-clave-larga-2026');
  const boxes = p.getByRole('checkbox');
  for (let i = 0; i < (await boxes.count()); i++) {
    await boxes.nth(i).click();
  }
  await p.waitForTimeout(400);
  const btn = p.getByRole('button', { name: 'Crear cuenta', exact: true });
  await btn.scrollIntoViewIfNeeded();
  const t0 = Date.now();
  await btn.click();
  await p.getByRole('dialog').waitFor();
  const t1 = Date.now();
  console.log('cuenta→portada ms', t1 - t0);
  // fluidez durante la entrada
  const fps = p.evaluate(
    () =>
      new Promise((r) => {
        const d = [];
        let l = performance.now();
        const e = l + 15500;
        const f = (n) => {
          d.push(n - l);
          l = n;
          n < e ? requestAnimationFrame(f) : r(d);
        };
        requestAnimationFrame(f);
      }),
  );
  await p.getByRole('dialog').waitFor({ state: 'detached', timeout: 30000 });
  console.log('portada→primer grupo ms', Date.now() - t1);
  const d = (await fps).sort((a, b) => a - b);
  console.log(
    'fotogramas',
    d.length,
    'mediana',
    d[d.length >> 1].toFixed(1),
    'p95',
    d[Math.floor(d.length * 0.95)].toFixed(1),
    'max',
    d.at(-1).toFixed(0),
  );
  await p.waitForTimeout(900);
  await p.getByRole('button', { name: 'Crear mi primer grupo' }).click();
  await p.waitForTimeout(500);
  console.log('aviso', await p.getByText('Elige con quién compartes y lo creamos.').count());
  await p.getByText('Piso', { exact: true }).first().click();
  await p.waitForTimeout(1200);
  await p.screenshot({ path: dir + '/elegido.png' });
  await p.getByRole('button', { name: 'Crear mi primer grupo' }).click();
  await p.waitForTimeout(2600);
  console.log('final', p.url());
  await c.send('Page.stopScreencast');
  console.log('peli', JSON.stringify(film), 'marcos', fr.length);
  await p.waitForTimeout(1500);
  // reapertura
  await p.goto(U + '/perfil');
  await p.waitForTimeout(1200);
  console.log('¿entrada otra vez?', await p.getByRole('dialog').count());
  const row = p.getByRole('button', { name: /Ver la película/ });
  await row.scrollIntoViewIfNeeded();
  await p.screenshot({ path: dir + '/perfil.png' });
  await row.click();
  await p.waitForTimeout(1500);
  await p.screenshot({ path: dir + '/re1.png' });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: dir + '/re2.png' });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(700);
  await p.screenshot({ path: dir + '/re3.png' });
  console.log('tras cerrar', p.url(), await p.getByRole('dialog').count(), 'peli', film.length);
  await p.goto(U + '/');
  await p.waitForTimeout(1500);
  console.log('eventos', ev.join(' | '));
  let list = '';
  fr.forEach(([t, buf], i) => {
    const f = `${dir}/${String(i).padStart(5, '0')}.jpg`;
    fs.writeFileSync(f, buf);
    const n = fr[i + 1]?.[0] ?? t + 0.5;
    list += `file '${f}'\nduration ${(n - t).toFixed(4)}\n`;
  });
  fs.writeFileSync(dir + '/l.txt', list);
  await b.close();
})().catch((e) => {
  console.log(e.message);
  process.exit(1);
});
