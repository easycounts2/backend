/**
 * Lo que `expo export -p web` no sabe hacer. Se lanza justo después, con las mismas variables de entorno:
 *
 *   node scripts/tras-exportar.mjs [carpeta]
 *
 * 1. Lector de recibos: copia el motor y los idiomas a /ocr, para no pedir nada a un tercero.
 * 2. Invitación: su propia descripción para WhatsApp y Mensajes.
 * 3. Política de contenido (CSP) en cada página, con la huella de sus guiones en línea.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const require = createRequire(import.meta.url);

// 1. Lector de recibos ------------------------------------------------------------------------------------
const ocr = join(dist, 'ocr');
mkdirSync(ocr, { recursive: true });
const js = join(dirname(require.resolve('tesseract.js/package.json')), 'dist');
const core = dirname(require.resolve('tesseract.js-core/package.json'));
const lang = (l) => join(dirname(require.resolve(`@tesseract.js-data/${l}/package.json`)), '4.0.0_best_int');
const files = [
  [js, 'worker.min.js'],
  [js, 'worker.min.js.LICENSE.txt'],
  // El motor elige una según el navegador. Llevan el binario dentro.
  [core, 'tesseract-core-lstm.wasm.js'],
  [core, 'tesseract-core-simd-lstm.wasm.js'],
  [core, 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  [core, 'LICENSE'],
  [lang('spa'), 'spa.traineddata.gz'],
  [lang('eng'), 'eng.traineddata.gz'],
];
for (const [from, name] of files) copyFileSync(join(from, name), join(ocr, name));

// 2. Invitación -------------------------------------------------------------------------------------------
const INVITE = {
  'og:title': 'Te han invitado a un grupo en easycounts',
  'og:description': 'Ábrelo para ver el grupo. Entras con tu nombre, sin crear cuenta.',
};
const invite = join(dist, 'unirse', '[token].html');
let page = readFileSync(invite, 'utf8');
for (const [property, content] of Object.entries(INVITE)) {
  const tag = new RegExp(`(<meta property="${property}" content=")[^"]*(")`);
  if (!tag.test(page)) throw new Error(`${invite} no tiene ${property}: la invitación saldría sin su descripción`);
  page = page.replace(tag, `$1${content}$2`);
}
writeFileSync(invite, page);

// 3. Política de contenido --------------------------------------------------------------------------------
const api = process.env.EXPO_PUBLIC_SUPABASE_URL ? new URL(process.env.EXPO_PUBLIC_SUPABASE_URL).origin : '';
const live = api.replace(/^http/, 'ws');
const captcha = 'https://challenges.cloudflare.com';
const pages = readdirSync(dist, { recursive: true }).filter((f) => String(f).endsWith('.html'));
if (!pages.length) throw new Error(`No hay páginas en ${dist}`);
for (const f of pages) {
  const file = join(dist, String(f));
  const html = readFileSync(file, 'utf8');
  const hashes = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
    (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
  );
  const policy = [
    `default-src 'self'`,
    // WebAssembly: solo para leer recibos.
    `script-src 'self' 'wasm-unsafe-eval' ${captcha} ${[...new Set(hashes)].join(' ')}`,
    // React Native Web escribe sus estilos en la página.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${api}`,
    `font-src 'self' data:`,
    `media-src 'self' blob:`,
    `connect-src 'self' data: blob: ${api} ${live} https://api.frankfurter.dev`,
    `worker-src 'self' blob:`,
    `frame-src ${captcha}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
  ]
    .map((d) => d.trim().replace(/ +/g, ' '))
    .join('; ');
  const out = html.replace(/<head>/, `<head><meta http-equiv="Content-Security-Policy" content="${policy}"/>`);
  if (out === html) throw new Error(`${file} no tiene <head>: saldría sin política de contenido`);
  writeFileSync(file, out);
}
console.log(`${pages.length} páginas con política de contenido y lector de recibos en /ocr`);
