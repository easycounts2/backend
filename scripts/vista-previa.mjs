/**
 * Después de `expo export`: pone en la página de invitación su propia descripción para WhatsApp y Mensajes.
 * Las demás páginas llevan la general de src/app/+html.tsx, que no puede saber qué ruta está pintando.
 *
 *   node scripts/vista-previa.mjs [carpeta]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const page = join(process.argv[2] ?? 'dist', 'unirse', '[token].html');
const INVITE = {
  'og:title': 'Te han invitado a un grupo en easycounts',
  'og:description': 'Ábrelo para ver el grupo. Entras con tu nombre, sin crear cuenta.',
};

let html = readFileSync(page, 'utf8');
for (const [property, content] of Object.entries(INVITE)) {
  const tag = new RegExp(`(<meta property="${property}" content=")[^"]*(")`);
  if (!tag.test(html)) throw new Error(`${page} no tiene ${property}: la invitación saldría sin su descripción`);
  html = html.replace(tag, `$1${content}$2`);
}
writeFileSync(page, html);
