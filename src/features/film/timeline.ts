/**
 * Medidas y tiempos de la película de introducción. Puro, para poder probarlo.
 *
 * Es una sola pieza dibujada en código con el símbolo de la app: saludo (con el nombre de cada
 * persona), cuatro ideas y cierre, cuyo símbolo vuela hasta la pantalla siguiente. Sin vídeo ni
 * audio. Todo se mide en unidades de un fotograma de 720 × 1280 y se escala entero.
 */
export const FRAME = { w: 720, h: 1280 } as const;

/** Milisegundos. En total, menos de 14 s: 1,95 + 0,48 + 4 × 2,2 + 1,6 + el vuelo final. */
export const TIME = {
  greeting: 1950,
  /** La noche sale del centro del anillo y llena la pantalla. */
  flood: 480,
  scene: 2200,
  end: 1600,
  fly: 640,
  /** Si el símbolo ya llega dibujado desde el registro, el saludo empieza aquí. */
  drawn: 700,
} as const;
export const SCENES = 4;

/** Dónde está el símbolo en cada momento: centro y radio del anillo. */
export const SYMBOL = {
  drawn: { x: 360, y: 610, r: 170 },
  greeting: { x: 184, y: 520, r: 100 },
  scene: { x: 348, y: 860, r: 214 },
  /** Logo horizontal, con el nombre al lado. */
  logo: { x: 136, y: 600, r: 56 },
} as const;

export interface Stage {
  /** Escala de las unidades del fotograma a puntos de pantalla. */
  s: number;
  x: number;
  y: number;
}

/** El fotograma cabe SIEMPRE entero: nunca se deforma ni se recorta el texto. El color va a sangre. */
export function stage(width: number, height: number): Stage {
  const s = Math.min(width / FRAME.w, height / FRAME.h);
  return { s, x: (width - FRAME.w * s) / 2, y: (height - FRAME.h * s) / 2 };
}

/** Radio, en puntos, con el que un disco centrado en (cx, cy) tapa hasta la esquina más lejana. */
export function coverRadius(width: number, height: number, cx: number, cy: number): number {
  return Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy)) + 2;
}

/** Ancho disponible para el nombre y tamaños de letra, en unidades. */
export const NAME = { max: 540, size: 168, min: 44 } as const;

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

/** La película sale sola solo a cuentas recientes. Quien ya usaba easycounts la tiene en Ajustes. */
export function isNewAccount(createdAt: string | undefined, within = 7 * 24 * 3600 * 1000, now = Date.now()): boolean {
  const born = Date.parse(createdAt ?? '');
  return Number.isFinite(born) && now - born < within;
}
