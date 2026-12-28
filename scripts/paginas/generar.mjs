/**
 * Páginas públicas para buscadores. La app pinta en el navegador, así que su HTML sale vacío: estas van escritas
 * enteras, sin cargar la app. Las llama scripts/tras-exportar.mjs antes de poner la política de contenido.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { PAGINAS } from './contenido.mjs';
import { repartir } from './reparto.mjs';

const require = createRequire(import.meta.url);
const leer = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const escapa = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dinero = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const cifra = new Intl.NumberFormat('es-ES', { useGrouping: 'always', maximumFractionDigits: 2 });

// El trazado sale del mismo archivo que usa la app: si cambia el logo, cambia aquí.
const NOMBRE = readFileSync(new URL('../../src/components/ui/wordmarkPath.ts', import.meta.url), 'utf8').match(
  /'([^']+)'/,
)[1];
/** Anillo y barras del logo, en la caja 0 0 212 60 del nombre. Mismas medidas que `markShape.logo`. */
function simbolo() {
  const [D, x, y] = [42, 0, 9];
  const [R, r] = [D / 2, D / 2 - 7.5];
  const a = (56 * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const p = (cx, cy) => `${(x + R + cx).toFixed(2)} ${(y + R + cy).toFixed(2)}`;
  const anillo = `M${p(R * c, -R * s)}A${R} ${R} 0 1 0 ${p(R * c, R * s)}L${p(r * c, r * s)}A${r} ${r} 0 1 1 ${p(r * c, -r * s)}Z`;
  const barra = (by) => `<rect x="${x + 17}" y="${y + by}" width="25" height="6" rx="3"/>`;
  return `<path d="${anillo}"/>${barra(13)}${barra(23)}`;
}
const LOGO = `<svg viewBox="0 6 212 48" role="img" aria-label="easycounts">${simbolo()}<path d="${NOMBRE}"/></svg>`;

function calculadora({ gasto, total, modo, unidad, partes }) {
  const centimos = repartir(
    Math.round(total * 100),
    partes.map(([, peso]) => peso),
  );
  const mayor = Math.max(...centimos);
  const filas = partes
    .map(
      ([nombre, peso], i) => `<div class="fila">
<div class="quien"><label for="p${i}">${escapa(nombre)}</label>
<span class="caja"><input id="p${i}" data-peso aria-describedby="modo" type="text" inputmode="decimal" autocomplete="off" value="${cifra.format(peso)}"><span class="unidad">${escapa(unidad)}</span></span></div>
<div class="barra" data-barra style="--largo:${(centimos[i] / mayor).toFixed(4)}"><output class="importe" data-importe for="total p${i}">${dinero.format(centimos[i] / 100)}</output></div>
</div>`,
    )
    .join('\n');
  return `<section class="reparto" aria-label="Calculadora de reparto"><div class="ancho" data-calculadora>
<div class="gasto"><label for="total">${escapa(gasto)}</label><span class="caja"><input id="total" data-total type="text" inputmode="decimal" autocomplete="off" value="${cifra.format(total)}"><span class="unidad">€</span></span></div>
<p class="modo" id="modo">${escapa(modo)}</p>
${filas}
<p class="aviso" data-aviso role="status"></p>
</div></section>`;
}

function lista(caso, api, clave) {
  if (!api || !clave) return '';
  return `<section class="lista" data-lista data-api="${escapa(api)}" data-clave="${escapa(clave)}" data-caso="${caso}" hidden><div class="ancho">
<h2>Te avisamos cuando salga</h2>
<form novalidate>
<label for="correo">Tu correo</label>
<input id="correo" name="correo" type="email" autocomplete="email" required>
<label class="marcar"><input type="checkbox" name="reserva"><span>Quiero reservar una plaza de las primeras. No se paga nada ahora.</span></label>
<div><button class="boton" type="submit">Avisadme</button></div>
<p data-estado role="status"></p>
</form>
<p class="letra">Guardamos tu correo, este caso y si quieres plaza, solo para avisarte del lanzamiento. Lo borramos a los 12 meses como mucho. Responsables: Sergio y Jorge (easycounts). <a href="/legal/privacidad">Privacidad</a></p>
<button class="enlace" type="button" data-quitar>Quitar mi correo de la lista</button>
</div></section>`;
}

function pagina(p, { web, api, clave }) {
  const url = `${web}/${p.ruta}`;
  const caso = p.ruta.startsWith('para/') ? p.ruta.slice(5) : p.ver[0].startsWith('para/') ? p.ver[0].slice(5) : 'otro';
  const enlace = (ruta) => PAGINAS.find((x) => x.ruta === ruta);
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapa(p.titulo)} · easycounts</title>
<meta name="description" content="${escapa(p.descripcion)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article"><meta property="og:site_name" content="easycounts"><meta property="og:locale" content="es_ES">
<meta property="og:title" content="${escapa(p.titulo)}"><meta property="og:description" content="${escapa(p.descripcion)}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${web}/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico"><link rel="preload" href="/letra/Onest_600SemiBold.ttf" as="font" type="font/ttf" crossorigin>
<style>${leer('./estilo.css')}</style></head>
<body><a class="salto" href="#contenido">Ir al contenido</a>
<header class="ancho cabecera"><a class="marca" href="/">${LOGO}</a><a href="/demo">Ver la demo</a></header>
<main id="contenido">
<div class="ancho portada"><h1>${escapa(p.h1)}</h1><p class="entrada">${escapa(p.entrada)}</p></div>
${calculadora(p.reparto)}
<div class="ancho texto">
${p.bloques.map(([t, ps]) => `<section class="bloque"><h2>${escapa(t)}</h2><div>${ps.map((x) => `<p>${escapa(x)}</p>`).join('')}</div></section>`).join('\n')}
<section class="bloque"><h2>Sigue leyendo</h2><div>${p.ver.map((r) => `<p><a href="/${r}">${escapa(enlace(r).titulo)}</a></p>`).join('')}</div></section>
</div>
<div class="ancho paso"><a class="boton" href="/demo">Probar la demo</a><span>Un piso inventado, sin registrarte.</span></div>
${lista(caso, api, clave)}
</main>
<footer class="ancho pie">${PAGINAS.filter((x) => x.menu)
    .map((x) => `<a href="/${x.ruta}">${x.menu}</a>`)
    .join(
      '',
    )}<a href="/ayuda">Ayuda</a><a href="/legal/privacidad">Privacidad</a><a href="/legal/condiciones">Condiciones</a></footer>
<script>${leer('./reparto.mjs').replace('export function', 'function')}
${leer('./pagina.js')}</script>
</body></html>
`;
}

export function escribirPaginas(dist, entorno) {
  const web = (entorno.web || 'https://easycounts-web.vercel.app').replace(/\/$/, '');
  for (const p of PAGINAS) {
    const archivo = join(dist, `${p.ruta}.html`);
    if (existsSync(archivo)) throw new Error(`${archivo} ya lo genera la app`);
    mkdirSync(dirname(archivo), { recursive: true });
    writeFileSync(archivo, pagina(p, { ...entorno, web }));
  }
  const letra = join(dist, 'letra');
  mkdirSync(letra, { recursive: true });
  const onest = dirname(require.resolve('@expo-google-fonts/onest/package.json'));
  for (const [peso, nombre] of [
    ['400Regular', 'Onest_400Regular.ttf'],
    ['600SemiBold', 'Onest_600SemiBold.ttf'],
  ])
    copyFileSync(join(onest, peso, nombre), join(letra, nombre));

  const urls = ['', 'demo', 'ayuda', ...PAGINAS.map((p) => p.ruta)];
  writeFileSync(
    join(dist, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${web}/${u}</loc></url>`).join('\n')}\n</urlset>\n`,
  );
  // Lo privado ya pide sesión; las invitaciones y el enlace del mediador llevan además «noindex» en vercel.json.
  writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${web}/sitemap.xml\n`);
  return PAGINAS.length;
}
