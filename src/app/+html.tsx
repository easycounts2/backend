import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { barsBox, ringPath } from '@/components/brand/geometry';
import { env } from '@/lib/env';
import { TOP_EDGE_ID } from '@/lib/topEdge';
import { markShape, palettes, THEME_KEY } from '@/theme/tokens';

/**
 * Lo primero que se ve, antes de que llegue la app: el símbolo, con el color del tema del móvil. Con
 * 4G lenta la app tarda varios segundos y una pantalla en blanco parece rota. Lo quita `_layout`.
 */
const SIZE = 72;
const BARS = barsBox(SIZE, markShape.logo);
const DARK = `--fondo:${palettes.dark.background};--anillo:${palettes.dark.ring};--barra:${palettes.dark.bar}`;
const BOOT = `
html{--fondo:${palettes.light.background};--anillo:${palettes.light.ring};--barra:${palettes.light.bar}}
@media (prefers-color-scheme:dark){html:not([data-tema=light]){${DARK}}}
html[data-tema=dark]{${DARK}}
html,body{background-color:var(--fondo)}
#${TOP_EDGE_ID}{position:fixed;top:0;left:0;right:0;height:12px;z-index:2147483647;pointer-events:none;background-color:var(--fondo);-webkit-background-clip:text;background-clip:text}
#arranque{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:var(--fondo)}
#arranque path{fill:var(--anillo)}
#arranque rect{fill:var(--barra);animation:arranque .9s cubic-bezier(.65,0,.35,1) infinite alternate}
#arranque rect:last-child{--x:6px}
@keyframes arranque{from{transform:translateX(0)}to{transform:translateX(var(--x,-4px))}}
@media (prefers-reduced-motion:reduce){#arranque rect{animation:none}}`;

/** El tema elegido en Ajustes manda sobre el del móvil desde el primer fotograma, antes de que llegue la app. */
const THEME = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.tema=t}catch(e){}`;

/**
 * Documento HTML de la web (solo al generar las páginas estáticas). Igual que el de Expo SDK 58,
 * con idioma, título y descripción para lectores de pantalla y buscadores (WCAG 2.4.2 y 3.1.1).
 * Si el dispositivo está en inglés, src/app/_layout.tsx cambia `lang` al cargar.
 * Hay que mantener headNodes y bodyNodes: son los scripts y estilos de la app.
 */
export default function Root({ children }: PropsWithChildren) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();
  return (
    <html {...htmlAttributes} lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <title>easycounts · Tus cuentas, claras. Sin discutir.</title>
        <meta
          name="description"
          content="Gastos compartidos para familias, parejas y pisos. Tus cuentas, claras. Sin discutir."
        />
        {/* Vista previa al compartir un enlace (WhatsApp, Mensajes…). La de las invitaciones la cambia
            scripts/tras-exportar.mjs, igual para todas: el nombre del grupo y quién invita no salen del enlace
            hasta que alguien lo abre. */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="easycounts" />
        <meta property="og:title" content="easycounts · Tus cuentas, claras. Sin discutir." />
        <meta
          property="og:description"
          content="Gastos compartidos para familias, parejas y pisos. Nada cuenta hasta que se acepta."
        />
        <meta property="og:image" content={`${env.EXPO_PUBLIC_WEB_URL}/og.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content="El símbolo de easycounts: una C abierta con dos barras iguales dentro" />
        <meta name="twitter:card" content="summary_large_image" />
        {/* Instalable en la pantalla de inicio (iPhone y Android) sin tienda. */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <meta name="theme-color" content={palettes.light.background} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="easycounts" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: BOOT }} />
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {/* Sin él, iPhone difumina el borde superior de la app instalada (src/lib/topEdge.ts). */}
        <div id={TOP_EDGE_ID} aria-hidden="true" />
        <div id="arranque" role="status" aria-label="easycounts">
          <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} overflow="visible">
            <path d={ringPath(SIZE, markShape.logo)} />
            {[BARS.top, BARS.bottom].map((y) => (
              <rect key={y} x={BARS.x} y={y} width={BARS.width} height={BARS.h} rx={BARS.h / 2} />
            ))}
          </svg>
        </div>
        {bodyNodes}
      </body>
    </html>
  );
}
