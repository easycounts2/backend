/* global createImageBitmap, OffscreenCanvas, atob, performance, PerformanceObserver */
/**
 * Mide en píxeles, sobre la web exportada, lo que DISENO.md afirma. No opina: escribe números.
 *   circulo   → el área de cada mitad frente al reparto que se lee, el centrado y la separación.
 *   paleta    → qué parte de cada pantalla es exactamente un color de src/theme/tokens.ts y qué se sale.
 *   contraste → los verdes del kit frente a los de las instrucciones del proyecto.
 *   arranque  → primera pintura y botón listo en la pantalla de invitación, con red y procesador frenados.
 * Uso: node scripts/plato/servidor.mjs <web exportada> &   node scripts/plato/medidas.cjs <circulo|paleta|contraste|arranque>
 */
const { readFileSync } = require('fs');
const { join } = require('path');

const { chromium } = require('playwright');

const { bank, session, SHOTS, URL_ } = require('./capturas.cjs');

const what = process.argv[2] ?? 'circulo';
const TOKENS = readFileSync(join(__dirname, '../../src/theme/tokens.ts'), 'utf8');
const hex = (name) => TOKENS.match(new RegExp(`\\b${name}: '(#[0-9A-Fa-f]{6})'`))[1].toUpperCase();
const LINK = '/unirse/ejemploPlatoIQgudkid6XdHlZTlNhmv1p0001';
const SCALE = 3;
let failed = false;
const row = (ok, ...a) => {
  if (!ok) failed = true;
  console.log(ok ? 'OK   ' : 'FALLA', ...a);
};

async function open(browser, scene, anon) {
  const ctx = await browser.newContext({
    locale: 'es-ES',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: SCALE,
  });
  await ctx.addInitScript(
    ([s, e, a]) => {
      for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v);
      if (!a) localStorage.setItem('sb-localhost-auth-token', s);
    },
    [JSON.stringify(session), bank, !!anon],
  );
  await ctx.addCookies([
    {
      name: 'plato',
      value: `m${Date.now()}${Math.random().toString(36).slice(2, 6)}.${scene ?? 'pendiente'}`,
      url: URL_,
    },
  ]);
  return ctx.newPage();
}

/** Filas del círculo: ancho entre el primer y el último píxel del color, aunque haya letra encima. */
const measure = (page, png, top, bottom) =>
  page.evaluate(
    async ([b64, a, b]) => {
      const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
      const g = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      g.drawImage(bmp, 0, 0);
      const { data } = g.getImageData(0, 0, bmp.width, bmp.height);
      const scan = (color) => {
        const [r, gr, bl] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
        const rows = [];
        for (let y = 0; y < bmp.height; y++) {
          let l = -1;
          let e = -1;
          for (let x = 0; x < bmp.width; x++) {
            const i = (y * bmp.width + x) * 4;
            if (data[i] === r && data[i + 1] === gr && data[i + 2] === bl) {
              if (l < 0) l = x;
              e = x;
            }
          }
          if (e - l > 40) rows.push([y, l, e]);
        }
        // Solo el tramo seguido más largo: un botón del mismo color no es el círculo.
        let best = [];
        let run = [];
        for (const w of rows) {
          run = run.length && w[0] === run[run.length - 1][0] + 1 ? [...run, w] : [w];
          if (run.length > best.length) best = run;
        }
        return {
          area: best.reduce((n, w) => n + w[2] - w[1] + 1, 0),
          from: best[0][0],
          to: best[best.length - 1][0],
          mid: best.reduce((n, w) => n + (w[1] + w[2] + 1) / 2, 0) / best.length,
          wide: Math.max(...best.map((w) => w[2] - w[1] + 1)),
        };
      };
      return { a: scan(a), b: scan(b), w: bmp.width };
    },
    [png.toString('base64'), top, bottom],
  );

async function circulo(browser) {
  const cases = [
    ['grupo pendiente', '/grupos/piso', { expected: 0.5 }],
    ['invitación', LINK, { scene: 'invitado', anon: true, expected: 0.5 }],
    ['gasto, tu parte y el resto', '/grupos/piso/gasto/mercado', {}],
    ['gasto de la cadena', '/grupos/leo/gasto/dentista', { scene: 'cadena' }],
  ];
  for (const [name, path, o] of cases) {
    const p = await open(browser, o.scene, o.anon);
    await p.goto(URL_ + path);
    await p.waitForTimeout(2500);
    let expected = o.expected;
    if (!expected) {
      const cents = await p.evaluate(() =>
        [...document.querySelectorAll('[aria-label]')]
          .map((e) => e.getAttribute('aria-label').match(/^[^:]+: ([\d.]+,\d\d)/))
          .filter(Boolean)
          .map((m) => Number(m[1].replace('.', '').replace(',', '.'))),
      );
      // En la página, la mitad de abajo va antes que la de arriba.
      expected = cents[1] / (cents[0] + cents[1]);
    }
    const m = await measure(p, await p.screenshot(), hex('pino'), hex('alba'));
    const got = m.a.area / (m.a.area + m.b.area);
    const gap = (m.b.from - m.a.to - 1) / SCALE;
    // Las mitades pueden ir desalineadas a propósito (falta liquidar): se centra el conjunto.
    const off = Math.abs((m.a.mid + m.b.mid) / 2 - m.w / 2) / SCALE;
    const side = Math.abs(m.a.mid - m.b.mid) / SCALE;
    row(
      Math.abs(got - expected) < 0.005 && off <= 0.5,
      `${name}: arriba ${(got * 100).toFixed(2)} % del área (reparto ${(expected * 100).toFixed(2)} %)`,
      `· descentrado ${off.toFixed(2)} px · diámetro ${(m.a.wide / SCALE).toFixed(1)} px · separación ${gap.toFixed(1)} px · desalineado ${side.toFixed(1)} px`,
    );
    await p.context().close();
  }
}

async function paleta(browser) {
  const names = ['bienvenida', 'registro', 'demo', 'grupos', 'grupo', 'aprobar', 'gasto-nuevo', 'liquidar', 'saldos'];
  const light = TOKENS.slice(TOKENS.indexOf('const light'), TOKENS.indexOf('export type Palette'));
  const known = new Set([
    ...['pino', 'menta', 'alba', 'tinta', 'tiza'].map(hex),
    ...[...light.matchAll(/#[0-9A-Fa-f]{6}/g)].map((m) => m[0].toUpperCase()),
  ]);
  const jobs = [...SHOTS.filter(([n]) => names.includes(n)), ['invitación', LINK, { scene: 'invitado', anon: 1 }]];
  for (const [name, path, o = {}] of jobs) {
    const p = await open(browser, o.scene, o.anon);
    await p.goto(URL_ + path);
    await p.waitForTimeout(2500);
    const png = await p.screenshot();
    const { total, colors } = await p.evaluate(async (b64) => {
      const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
      const g = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      g.drawImage(bmp, 0, 0);
      const { data } = g.getImageData(0, 0, bmp.width, bmp.height);
      const n = {};
      for (let i = 0; i < data.length; i += 4) {
        const k = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
        n[k] = (n[k] ?? 0) + 1;
      }
      const list = Object.entries(n).map(([k, v]) => ['#' + Number(k).toString(16).padStart(6, '0').toUpperCase(), v]);
      return { total: data.length / 4, colors: list.sort((x, y) => y[1] - x[1]).slice(0, 60) };
    }, png.toString('base64'));
    const pct = (n) => (n / total) * 100;
    const on = colors.filter(([c]) => known.has(c)).reduce((n, [, v]) => n + v, 0);
    const out = colors.filter(([c, v]) => !known.has(c) && pct(v) >= 0.1);
    row(
      !out.length,
      `${name}: ${pct(on).toFixed(1)} % en tokens (el resto, bordes suavizados de letra)`,
      out.length ? '· fuera: ' + out.map(([c, v]) => `${c} ${pct(v).toFixed(2)} %`).join(', ') : '',
    );
    await p.context().close();
  }
}

function contraste() {
  const lum = (c) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(c.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const sets = [
    ['kit (en la app)', hex('pino'), hex('alba'), hex('tiza')],
    ['instrucciones, oscuro', '#173B33', '#F2A65A', '#F6F7F1'],
    ['instrucciones, claro', '#1D4A3E', '#F6B26B', '#F6F7F1'],
  ];
  for (const [n, green, peach, bg] of sets)
    row(
      ratio(green, bg) >= 4.5 && ratio(hex('tinta'), peach) >= 4.5,
      `${n}: ${green} sobre ${bg} ${ratio(green, bg).toFixed(1)}:1 · blanco sobre el verde ${ratio('#FFFFFF', green).toFixed(1)}:1`,
      `· verde frente a melocotón ${peach} ${ratio(green, peach).toFixed(1)}:1 · tinta sobre melocotón ${ratio(hex('tinta'), peach).toFixed(1)}:1`,
    );
}

async function arranque(browser) {
  // 4G lenta de Lighthouse (1,6 Mb/s, 150 ms) y un procesador cuatro veces más lento.
  for (const [n, net, cpu] of [
    ['móvil modesto con 4G lenta', { latency: 150, downloadThroughput: 204800, uploadThroughput: 96000 }, 4],
    ['móvil medio con 4G normal', { latency: 60, downloadThroughput: 1250000, uploadThroughput: 625000 }, 2],
  ]) {
    const p = await open(browser, 'invitado', true);
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...net });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    let bytes = 0;
    if (process.env.SHOT) setTimeout(() => void p.screenshot({ path: process.env.SHOT }).catch(() => {}), 1500);
    cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
    await p.goto(URL_ + LINK, { waitUntil: 'commit' });
    await p.getByRole('button', { name: 'Pedir entrar' }).waitFor({ timeout: 60000 });
    const ready = await p.evaluate(() => performance.now());
    const seen = await p.evaluate(() => performance.getEntriesByName('first-paint')[0]?.startTime);
    row(
      ready < 10000,
      `${n}: el círculo se ve a los ${(seen / 1000).toFixed(1)} s · botón listo ${(ready / 1000).toFixed(1)} s · ${(bytes / 1024).toFixed(0)} KB`,
    );
    await p.context().close();
  }
}

(async () => {
  if (what === 'contraste') contraste();
  else {
    const browser = await chromium.launch();
    await { circulo, paleta, arranque }[what](browser);
    await browser.close();
  }
  process.exitCode = failed ? 1 : 0;
})();
