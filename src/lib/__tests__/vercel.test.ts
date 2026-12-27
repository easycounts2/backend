import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Config = {
  git?: { deploymentEnabled?: Record<string, boolean> };
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const config = JSON.parse(readFileSync(join(__dirname, '../../../vercel.json'), 'utf8')) as Config;

/** Lo que Vercel mandaría como Cache-Control: si coinciden varias reglas, vale la última. */
const cacheOf = (path: string) =>
  config.headers
    .filter((h) => new RegExp(`^${h.source}$`).test(path))
    .flatMap((h) => h.headers)
    .filter((h) => h.key === 'Cache-Control')
    .at(-1)?.value;

/** Cada vista previa gasta horas de compilación del plan gratuito y hace cola con producción. */
it('solo se compilan main y las ramas vista-*', () => {
  expect(config.git?.deploymentEnabled).toEqual({ '**': false, main: true, 'vista-*': true });
});

it('lo que lleva huella en el nombre se guarda en el navegador', () => {
  for (const file of ['/_expo/static/js/web/entry-0a1b.js', '/assets/assets/film/pelicula.0a1b.webm'])
    expect(cacheOf(file)).toBe('public, max-age=2592000, immutable');
});

/** Guardarlos dejaría a la gente en una versión anterior. */
it('las páginas y sw.js se piden siempre', () => {
  for (const page of ['/', '/bienvenida', '/grupos/1/saldos', '/sw.js', '/manifest.webmanifest'])
    expect(cacheOf(page)).toBeUndefined();
});
