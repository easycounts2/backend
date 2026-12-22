/**
 * Medidas y tiempos de la película de introducción. Puro, para poder probarlo.
 *
 * La película son tres piezas que se ven como una: saludo nativo (con el nombre de cada persona),
 * metraje (sin nombre, sin audio) y cierre nativo, cuyo círculo vuela hasta la pantalla siguiente.
 * Todo se mide en unidades del fotograma original (720 × 1280) y se escala entero.
 */
export const FRAME = { w: 720, h: 1280 } as const;
/** El metraje lleva 160 unidades más arriba y abajo: en móviles altos se llena sin recortar texto. */
export const BLEED = 160;

/** Milisegundos. En total, menos de 14 s: 1,95 + 0,33 + 9,5 + 1,5 + el vuelo final. */
export const TIME = {
  greeting: 1950,
  zoom: 333,
  footage: 9500,
  end: 1500,
  fly: 640,
  /** Si el círculo ya llega dibujado desde el registro, el saludo empieza aquí. */
  drawn: 600,
  /** Lo que el saludo espera al metraje, como mucho, antes de pasar a la versión nativa. */
  patience: 1500,
  /** Cada escena de la versión nativa. */
  scene: 2300,
} as const;
export const SCENES = 4;

/** Dónde está el círculo en cada momento, medido sobre los fotogramas originales. */
export const CIRCLE = {
  drawn: { x: 360, y: 640, r: 200 },
  greeting: { x: 360, y: 547, r: 127 },
  allSquare: { x: 360, y: 639, r: 163 },
  logo: { x: 360, y: 508, r: 41 },
} as const;

/** Segundo del metraje en que empieza cada una de las tres ideas (escritorio). */
export const IDEAS_AT = [4.75, 6.4, 8.8] as const;

export interface Stage {
  /** Escala de las unidades del fotograma a puntos de pantalla. */
  s: number;
  x: number;
  y: number;
  /** El fotograma va enmarcado (escritorio, tableta) en vez de llenar la pantalla. */
  framed: boolean;
}

/** El fotograma cabe SIEMPRE entero: nunca se deforma ni se recorta el texto. */
export function stage(width: number, height: number): Stage {
  const framed = width / height > 0.66;
  const s = framed
    ? Math.min((height * 0.84) / FRAME.h, (width * 0.8) / FRAME.w)
    : Math.min(width / FRAME.w, height / FRAME.h);
  return { s, x: (width - FRAME.w * s) / 2, y: (height - FRAME.h * s) / 2, framed };
}

/** Radio (en unidades) con el que el círculo del saludo tapa toda la pantalla. */
export function coverRadius(width: number, height: number, s: number): number {
  return (Math.hypot(width / 2, height * 0.6) * 1.08) / s;
}

/** Ancho disponible para el nombre y tamaños de letra, en unidades. */
export const NAME = { max: 560, size: 187, min: 44 } as const;

/** Nombre para saludar: entero si es corto; si no, la primera palabra. Vacío → sin nombre. */
export function greetingName(displayName: string | null | undefined): string {
  const clean = (displayName ?? '').replace(/\s+/g, ' ').trim();
  // Sin nombre, el perfil puede traer el email: no se saluda con una dirección.
  if (!clean || clean.includes('@')) return '';
  return clean.length <= 12 ? clean : clean.split(' ')[0];
}

/** Tamaño de letra para que quepa en una línea, sabiendo cuánto ocupa a tamaño completo. */
export function nameSize(widthAtFull: number): number {
  if (!(widthAtFull > 0)) return NAME.size;
  return Math.max(NAME.min, Math.min(NAME.size, (NAME.size * NAME.max) / widthAtFull));
}

/** Segundo en que se salta, para la medición: '0'…'20'. */
export function skipSecond(ms: number): string {
  return String(Math.max(0, Math.min(20, Math.floor(ms / 1000))));
}

/** La película sale sola solo a cuentas recientes. Quien ya usaba easycounts la tiene en Perfil. */
export function isNewAccount(createdAt: string | undefined, within = 7 * 24 * 3600 * 1000, now = Date.now()): boolean {
  const born = Date.parse(createdAt ?? '');
  return Number.isFinite(born) && now - born < within;
}
