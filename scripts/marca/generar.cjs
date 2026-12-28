/**
 * Saca del código todas las imágenes de la marca: icono, portada de arranque, web y tarjeta de enlace. La forma y los
 * colores salen de src/theme/tokens.ts y src/components/brand/geometry.ts, así que no pueden separarse de la app.
 *
 * Uso: node scripts/marca/generar.cjs            → assets/images y public
 *      node scripts/marca/generar.cjs <carpeta>  → además, el kit suelto en SVG y PNG
 * Necesita `playwright` (vale en NODE_PATH) y, si no es el de Playwright, el navegador en CHROME.
 */
const { mkdirSync, readFileSync, writeFileSync } = require('fs');
const { join } = require('path');

const { chromium } = require('playwright');

const ROOT = join(__dirname, '../..');
const { barsBox, ringPath } = require('../../src/components/brand/geometry.ts');
const TOKENS = readFileSync(join(ROOT, 'src/theme/tokens.ts'), 'utf8');
const hex = (name) => TOKENS.match(new RegExp(`\\b${name}: '(#[0-9A-Fa-f]{6})'`))[1];
const SHAPE = Object.fromEntries(
  [...TOKENS.match(/logo: \{([^}]+)\}/)[1].matchAll(/(\w+): ([\d.]+)(?: \/ (\d+))?/g)].map(([, k, a, b]) => [
    k,
    Number(a) / Number(b ?? 1),
  ]),
);
const WORDMARK = readFileSync(join(ROOT, 'src/components/ui/wordmarkPath.ts'), 'utf8').match(/'(M[^']+)'/)[1];
const [noche, azul, cielo, tinta, papel, claro] = ['noche', 'azul', 'cielo', 'tinta', 'papel', 'anilloClaro'].map(hex);

const D = 42;
const BARS = barsBox(D, SHAPE);
const RING = ringPath(D, SHAPE);
const symbol = (ring, bar) =>
  `<path fill="${ring}" d="${RING}"/>` +
  [BARS.top, BARS.bottom]
    .map(
      (y) => `<rect fill="${bar}" x="${BARS.x}" y="${y}" width="${BARS.width}" height="${BARS.h}" rx="${BARS.h / 2}"/>`,
    )
    .join('');
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`;
/** El símbolo centrado en un cuadrado, ocupando `part` de su lado. */
const square = (ring, bar, part, under = '') => {
  const side = D / part;
  return svg(
    side,
    side,
    `${under.replaceAll('SIDE', side)}<g transform="translate(${(side - D) / 2} ${(side - D) / 2})">${symbol(ring, bar)}</g>`,
  );
};
const fill = (color) => `<rect width="SIDE" height="SIDE" fill="${color}"/>`;
const name = (color, x, y) => `<path fill="${color}" transform="translate(${x} ${y})" d="${WORDMARK}"/>`;
const horizontal = (ring, bar, text, bg) =>
  svg(209, 42, `${bg ? `<rect width="209" height="42" fill="${bg}"/>` : ''}${symbol(ring, bar)}${name(text, -3, -9)}`);
const stacked = (ring, bar, text) =>
  svg(155, 100, `<g transform="translate(47.5 0) scale(1.4286)">${symbol(ring, bar)}</g>${name(text, -57, 48)}`);

const font = (w, file) =>
  `@font-face{font-family:O;font-weight:${w};src:url(data:font/ttf;base64,${readFileSync(join(ROOT, 'node_modules/@expo-google-fonts/onest', file)).toString('base64')})}`;
const card = () => `<style>${font(600, '600SemiBold/Onest_600SemiBold.ttf')}
  body{margin:0;width:1200px;height:630px;background:${noche};color:${papel};font:600 76px/1.1 O;letter-spacing:-.035em;position:relative}
  svg{position:absolute;overflow:visible} p{position:absolute;left:590px;top:264px;margin:0}</style>
  <svg style="left:96px;top:115px;width:400px;height:400px" viewBox="0 0 42 42">${symbol(claro, cielo)}</svg>
  <svg style="left:590px;top:136px;width:251px;height:68px" viewBox="57 9 155 42">${name(claro, 0, 0)}</svg>
  <p>Tus cuentas,<br>claras.<br>Sin discutir.</p>`;

const icon = square(claro, cielo, 0.6, fill(noche));
const [images, web] = ['assets/images', 'public/icons'].map((d) => join(ROOT, d));
const jobs = [
  [join(images, 'icon.png'), icon, 1024, true],
  [join(images, 'android-icon-background.png'), square('none', 'none', 1, fill(noche)), 1024, true],
  // Android recorta el icono: solo se ve seguro el 61 % central.
  [join(images, 'android-icon-foreground.png'), square(claro, cielo, 0.42), 1024],
  [join(images, 'android-icon-monochrome.png'), square('#FFFFFF', '#FFFFFF', 0.42), 1024],
  [join(images, 'splash-icon.png'), square(noche, azul, 0.44), 1024],
  [join(images, 'splash-icon-dark.png'), square(claro, cielo, 0.44), 1024],
  [join(images, 'favicon.png'), square(noche, azul, 0.96), 48],
  [join(web, 'apple-touch-icon.png'), icon, 180, true],
  [join(web, 'icon-192.png'), icon, 192, true],
  [join(web, 'icon-512.png'), icon, 512, true],
  [join(web, 'icon-maskable-512.png'), square(claro, cielo, 0.5, fill(noche)), 512, true],
];

const kit = process.argv[2];
if (kit) {
  mkdirSync(kit, { recursive: true });
  const files = {
    'horizontal-color': [horizontal(noche, azul, tinta), 2090],
    'horizontal-invertida': [horizontal(claro, cielo, claro), 2090],
    'horizontal-monocroma': [horizontal(tinta, tinta, tinta), 2090],
    'horizontal-negativo': [horizontal('#FFFFFF', '#FFFFFF', '#FFFFFF'), 2090],
    'apilada-color': [stacked(noche, azul, tinta), 1550],
    'apilada-invertida': [stacked(claro, cielo, claro), 1550],
    'simbolo-color': [square(noche, azul, 1), 1000],
    'simbolo-invertido': [square(claro, cielo, 1), 1000],
    'simbolo-monocromo': [square(tinta, tinta, 1), 1000],
    'simbolo-negativo': [square('#FFFFFF', '#FFFFFF', 1), 1000],
    'icono-app-1024': [icon, 1024],
    'avatar-redes-1000': [square(claro, cielo, 0.55, fill(noche)), 1000],
  };
  for (const [n, [body, width]] of Object.entries(files)) {
    writeFileSync(join(kit, `easycounts-${n}.svg`), body);
    jobs.push([join(kit, `easycounts-${n}.png`), body, width, /icono|avatar/.test(n)]);
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  const page = await browser.newPage();
  for (const [path, body, width, opaque] of jobs) {
    const [, w, h] = body.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    const height = Math.round((width * h) / w);
    await page.setViewportSize({ width, height });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:${width}px;height:${height}px}</style>${body}`);
    await page.screenshot({ path, omitBackground: !opaque });
  }
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(card());
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.screenshot({ path: join(ROOT, 'public/og.png') });
  await browser.close();
  console.log(`${jobs.length + 1} imágenes`);
})();
