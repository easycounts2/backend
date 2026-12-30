/**
 * Sistema de diseño easycounts.
 * Fuente de verdad de la forma: logo definitivo del Drive compartido (Kit de marca > Propuestas def,
 * 26/12/2026): un anillo abierto, la «C» de cuentas, con dos barras iguales dentro, el «=».
 * El color lo decidió Sergio el 27/12: la gama va hacia los azules, no hacia los verdes.
 *
 * Un solo tono, de la noche al papel. Sin degradados y sin un segundo color de acento.
 *   Noche  #113A78  → el anillo y el lienzo de los momentos protagonistas
 *   Azul   #0D6AD7  → lo que se toca y las barras: lo que ya cuenta
 *   Cielo  #97C9FD  → las barras sobre fondo oscuro, y lo que aún espera
 *   Bruma  #DCE9FA  → superficies tranquilas
 *   Tinta  #111B2E  → texto
 *   Papel  #F6F9FD  → fondo
 * El saldo se dice en pastel, solo en las barras del símbolo (Sergio, 29/12): dos azules si te deben; el más oscuro y amarillo, si debes.
 * El rojo es solo para errores. Tipografía: Onest (Google Fonts), la misma del nombre en el logo.
 */
import { Platform } from 'react-native';

export const brand = {
  noche: '#113A78',
  azul: '#0D6AD7',
  cielo: '#97C9FD',
  bruma: '#DCE9FA',
  tinta: '#111B2E',
  papel: '#F6F9FD',
  /** El anillo sobre fondos oscuros (versión invertida del logo). */
  anilloClaro: '#F4F8FE',
} as const;

type PaletteKey =
  | 'background'
  | 'surface'
  | 'surfaceMuted'
  | 'text'
  | 'textMuted'
  | 'border'
  | 'primary'
  | 'onPrimary'
  | 'primarySoft'
  | 'accent'
  | 'onAccent'
  | 'accentSoft'
  | 'danger'
  | 'dangerSoft'
  | 'positive'
  | 'negative'
  | 'overlay'
  | 'thumb'
  | 'ring'
  | 'bar'
  | 'onBar'
  | 'barSoft'
  | 'onBarSoft'
  | 'balanceTop'
  | 'balanceLow'
  | 'owe'
  | 'hero'
  | 'onHero'
  | 'onHeroMuted'
  | 'heroBar'
  | 'onHeroBar'
  | 'heroRing'
  | 'heroVeil'
  | 'tint';

const light: Record<PaletteKey, string> = {
  background: brand.papel,
  surface: '#FFFFFF',
  surfaceMuted: '#EAF1FA',
  text: brand.tinta,
  textMuted: '#55647A',
  border: '#DAE3EE',
  // Lo que se toca: azul vivo, el único acento. La noche queda para el anillo y los momentos protagonistas.
  primary: brand.azul,
  onPrimary: '#FFFFFF',
  primarySoft: brand.bruma,
  accent: brand.azul,
  onAccent: '#FFFFFF',
  accentSoft: '#E3EEFC',
  danger: '#B3261E',
  dangerSoft: '#F9DEDC',
  positive: brand.azul,
  negative: brand.noche,
  overlay: 'rgba(17,27,46,0.35)',
  thumb: '#FFFFFF',
  ring: brand.noche,
  bar: brand.azul,
  onBar: '#FFFFFF',
  barSoft: brand.cielo,
  onBarSoft: brand.tinta,
  balanceTop: brand.cielo,
  balanceLow: '#4A97EE',
  owe: '#FFE08A',
  // El momento protagonista de una pantalla: noche, con las barras en cielo. Igual en claro y en oscuro.
  hero: brand.noche,
  onHero: '#FFFFFF',
  onHeroMuted: '#C9DCF7',
  heroBar: brand.cielo,
  onHeroBar: brand.tinta,
  heroRing: '#3E6DB8',
  // Sobre una foto de portada: hasta con una foto blanca, el texto blanco cumple AA.
  heroVeil: 'rgba(17,58,120,0.78)',
  // Tarjeta de un grupo donde te toca hacer algo; las demás van en bruma.
  tint: '#CDE2FC',
};

export type Palette = Record<PaletteKey, string>;

const dark: Palette = {
  background: '#0B1322',
  surface: '#121D31',
  surfaceMuted: '#16233A',
  text: '#EDF3FB',
  textMuted: '#9FB0C8',
  border: '#22314B',
  primary: brand.cielo,
  onPrimary: brand.tinta,
  primarySoft: '#1B3358',
  accent: brand.cielo,
  onAccent: brand.tinta,
  accentSoft: '#172C4D',
  danger: '#F2B8B5',
  dangerSoft: '#3B1D1B',
  positive: brand.cielo,
  negative: '#D3DDEC',
  overlay: 'rgba(0,0,0,0.5)',
  thumb: '#FFFFFF',
  ring: brand.anilloClaro,
  bar: brand.cielo,
  onBar: brand.tinta,
  barSoft: '#24508C',
  onBarSoft: '#FFFFFF',
  balanceTop: brand.cielo,
  balanceLow: '#4A97EE',
  owe: '#FBE3A0',
  hero: brand.noche,
  onHero: '#FFFFFF',
  onHeroMuted: '#C9DCF7',
  heroBar: brand.cielo,
  onHeroBar: brand.tinta,
  heroRing: '#3E6DB8',
  heroVeil: 'rgba(17,58,120,0.78)',
  tint: '#1F3D6B',
};

export const palettes = { light, dark } as const;

/** Botón «Movimientos» de «+»: el fondo casi transparente. `contrast.test.ts` mide el texto sobre la mezcla. */
export const glass = {
  light: { pane: 'rgba(201,217,240,0.45)', edge: 'rgba(17,58,120,0.28)' },
  dark: { pane: 'rgba(27,51,88,0.5)', edge: 'rgba(151,201,253,0.36)' },
} as const;

/** Escala de espaciado en múltiplos de 4. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Radios del kit: 10 en campos, 20 en tarjetas, píldora en botones y etiquetas. */
export const radius = { field: 10, md: 14, card: 20, panel: 28, pill: 999 } as const;

/** Única sombra de la marca: larga y difusa, y solo en lo que se puede tocar. */
export const touchShadow = '0 8px 20px -10px rgba(17,27,46,0.5)';

/**
 * Movimiento de easycounts. Se define como los colores: con nombre propio y pocas piezas.
 * Regla: cada animación explica un cambio (repartir, aprobar, liquidar, ocultar), usa solo
 * transform y opacity, dura entre 150 y 450 ms (la liquidación, el clímax, hasta 900 ms) y se
 * puede interrumpir. Con «reducir movimiento» todo salta al estado final con un fundido corto
 * (ver src/lib/motion.ts). Catálogo completo: DISENO.md.
 */
export const motion = {
  /** Pulsaciones, cambios de color. */
  fast: 150,
  /** Aparecer, desaparecer, reordenar. */
  base: 240,
  /** Contadores de saldo, las barras al moverse. */
  slow: 420,
  /** Clímax: las barras se alinean al liquidar. Único caso por encima de 450 ms. */
  climax: 900,
  /** Escala al pulsar un botón o una fila. */
  pressScale: 0.97,
  /** Fundido que sustituye a cualquier movimiento con «reducir movimiento». */
  reduced: 150,
} as const;

/**
 * Curvas con nombre (cubic-bezier). Todas «salen» rápido y aterrizan suave: nada rebota
 * salvo el encaje, que asienta con un único, pequeño rebase.
 *   reparto → las barras se mueven cuando cambia un importe: responde ya y se posa.
 *   encaje  → algo queda decidido (aprobar, cuadrar): un 3 % de rebase y quieto.
 *   velo    → ocultar o desvelar lo privado: lento al principio, como una cortina.
 *   salida  → lo que se va: acelera hacia fuera, sin llamar la atención.
 */
export const curves = {
  reparto: [0.2, 0.8, 0.2, 1],
  encaje: [0.34, 1.36, 0.64, 1],
  velo: [0.65, 0, 0.35, 1],
  salida: [0.4, 0, 1, 1],
} as const;

/** Muelle del clímax (liquidar): firme, sin oscilar más de una vez. */
export const climaxSpring = { damping: 16, stiffness: 140, mass: 1 } as const;

/** Muelle del viaje entre pantallas: responde ya y se posa sin rebasar. */
export const flightSpring = { damping: 31, stiffness: 250, mass: 1, energyThreshold: 1e-4 } as const;

/**
 * Proporciones del símbolo, medidas en el SVG del logo definitivo y divididas por su diámetro (42).
 * `logo` es la marca tal cual. `living` es la misma forma como interfaz: el anillo afina y las
 * barras crecen para que quepa un importe dentro.
 */
export const markShape = {
  logo: { stroke: 7.5 / 42, mouth: 56, x: 17 / 42, bar: 6 / 42, gap: 4 / 42 },
  living: { stroke: 0.11, mouth: 58, x: 0.25, bar: 0.2, gap: 0.06 },
} as const;
export type MarkShape = { stroke: number; mouth: number; x: number; bar: number; gap: number };

/** Cuánto se mueven las barras, en proporción al diámetro. Alineadas = al día. */
export const step = {
  /** Lo que se sale la barra de abajo cuando algo espera una decisión. */
  apart: 0.09,
  /** Lo que se mete la de arriba cuando falta liquidar. */
  shift: 0.055,
} as const;

/** El símbolo como interfaz (`LivingMark`). */
export const living = {
  /** Desde dónde llegan las barras al entrar por la boca de la «C» (1 = reposo). */
  arrive: 2.6,
  /** Cuánto más recorre el dedo que la barra: se nota el peso. */
  effort: 2.2,
  /** Más allá de los topes, solo pasa esta parte del recorrido. */
  rubber: 0.25,
  /** Al soltar por debajo de este valor, encajan. */
  snap: 0.4,
} as const;

export const fonts = {
  regular: 'Onest_400Regular',
  medium: 'Onest_500Medium',
  semibold: 'Onest_600SemiBold',
  bold: 'Onest_700Bold',
  /** Solo una palabra, y solo en la entrada (`Headline`). */
  serif: 'Newsreader_500Medium_Italic',
} as const;

/**
 * Escala tipográfica del kit: titulares en SemiBold con interletraje negativo y etiquetas en
 * mayúsculas al +16 %. Los importes usan cifras tabulares para que no «bailen».
 */
export const type = {
  hero: { fontFamily: fonts.semibold, fontSize: 56, lineHeight: 60, letterSpacing: -2.24 },
  display: { fontFamily: fonts.semibold, fontSize: 40, lineHeight: 44, letterSpacing: -1.6 },
  title: { fontFamily: fonts.semibold, fontSize: 32, lineHeight: 37, letterSpacing: -0.8 },
  heading: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.92,
    textTransform: 'uppercase' as const,
  },
  amount: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, fontVariant: ['tabular-nums' as const] },
} as const;

export type TypeVariant = keyof typeof type;

/** Tamaño mínimo de zona táctil (Apple HIG 44 pt, Material 48 dp). */
export const touchTarget = Platform.select({ android: 48, default: 44 });

/** Dónde se guarda en el dispositivo el tema elegido en Ajustes. */
export const THEME_KEY = 'easycounts.theme';
