import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Color de la franja de la hora y la batería en la web instalada. Desde iOS 26, iPhone difumina ahí el
 * borde de la página salvo que encuentre arriba un elemento fijo, a todo el ancho y de más de 10 px con
 * color propio: entonces pinta la franja lisa con ese color. No lee `theme-color`; Android sí.
 * El elemento es `#borde` (+html.tsx): declara el color sin pintar nada, así que no tapa contenido.
 *
 * Manda la capa que está más arriba en pantalla: salida rápida, película y, si no hay, el tema.
 */
const ORDER = ['exit', 'film', 'theme'] as const;
type Layer = (typeof ORDER)[number];

export const TOP_EDGE_ID = 'borde';

const layers: Partial<Record<Layer, string>> = {};

function paint() {
  const color = ORDER.map((l) => layers[l]).find(Boolean);
  if (layers.theme) document.documentElement.style.setProperty('--fondo', layers.theme);
  if (!color) return;
  document.getElementById(TOP_EDGE_ID)?.style.setProperty('background-color', color);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

/** Declara el color de una capa mientras esté en pantalla; `null` si ahora no toca el borde. */
export function useTopEdge(layer: Layer, color: string | null) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !color) return;
    layers[layer] = color;
    paint();
    return () => {
      delete layers[layer];
      paint();
    };
  }, [layer, color]);
}
