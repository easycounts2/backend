/**
 * Sistema de diseño EasyCounts.
 * Fuente de verdad: kit de marca del Drive compartido (Marketing > Kit de marca EasyCounts,
 * `easycounts-tokens.json`, diciembre 2026).
 *
 * Paleta de 5 colores de marca + neutros derivados. Sin degradados, sin morado, sin azul.
 *   Pino   #1F5442  → color principal, acciones, marca
 *   Menta  #CDE6D4  → superficies y estados tranquilos (pendiente)
 *   Alba   #F2A25C  → «Albaricoque» en el kit: la otra mitad del símbolo, gesto clave y saldado
 *   Tinta  #14201B  → texto
 *   Tiza   #FAFAF7  → fondo
 * Tipografía: Onest (Google Fonts).
 */
import { Platform } from 'react-native';

export const brand = {
  pino: '#1F5442',
  menta: '#CDE6D4',
  alba: '#F2A25C',
  tinta: '#14201B',
  tiza: '#FAFAF7',
  /** Mitad superior del símbolo sobre fondos oscuros (versión invertida del logo). */
  simboloClaro: '#F4F8F5',
} as const;

/**
 * Tonos de la película de introducción, medidos en el metraje: el saludo, el cierre y el fondo nativos
 * tienen que casar con él sin que se note la costura. Solo para `src/features/film`.
 */
export const film = {
  green: '#153F36',
  cream: '#F6F6F1',
  alba: '#F2A862',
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
  | 'symbolTop';

const light: Record<PaletteKey, string> = {
  background: brand.tiza,
  surface: '#FFFFFF',
  surfaceMuted: '#EEF5F0',
  text: brand.tinta,
  textMuted: '#5B6B64',
  border: '#E3E7E2',
  primary: brand.pino,
  onPrimary: '#FFFFFF',
  primarySoft: brand.menta,
  accent: brand.alba,
  onAccent: brand.tinta,
  accentSoft: '#FDEBDB',
  danger: '#B3261E',
  dangerSoft: '#F9DEDC',
  positive: brand.pino,
  negative: '#9A5A22',
  overlay: 'rgba(20,32,27,0.35)',
  thumb: '#FFFFFF',
  symbolTop: brand.pino,
};

export type Palette = Record<PaletteKey, string>;

const dark: Palette = {
  background: '#0F1714',
  surface: '#16211C',
  surfaceMuted: '#18261F',
  text: '#EDF2EE',
  textMuted: '#9DB0A7',
  border: '#24332D',
  primary: brand.menta,
  onPrimary: brand.tinta,
  primarySoft: '#1F3A2E',
  accent: brand.alba,
  onAccent: brand.tinta,
  accentSoft: '#3A2A1B',
  danger: '#F2B8B5',
  dangerSoft: '#3B1D1B',
  positive: brand.menta,
  negative: '#F2A25C',
  overlay: 'rgba(0,0,0,0.5)',
  thumb: '#FFFFFF',
  symbolTop: brand.simboloClaro,
};

export const palettes = { light, dark } as const;

/**
 * Campos de color: superficies grandes de marca, como en las piezas de campaña del kit.
 * En los saldos el color cuenta el estado, con el código del kit:
 *   menta → hay algo pendiente · pino → aceptado, falta liquidar · alba → saldado.
 * `tiza` es el fondo normal y `velo` el neutro del modo discreto (no delata el estado).
 */
export type FieldName = 'tiza' | 'menta' | 'pino' | 'alba' | 'velo';
export interface Field {
  bg: string;
  text: string;
  muted: string;
  /** Mitades del símbolo sobre este fondo (versiones aprobadas del logo). */
  top: string;
  bottom: string;
  pill: string;
  onPill: string;
}

const pino: Field = {
  bg: brand.pino,
  text: brand.tiza,
  muted: brand.menta,
  top: brand.simboloClaro,
  bottom: brand.alba,
  pill: brand.menta,
  onPill: brand.pino,
};
// Sobre albaricoque el símbolo va en versión monocroma: las dos mitades, ya iguales.
const alba: Field = {
  bg: brand.alba,
  text: brand.tinta,
  muted: brand.tinta,
  top: brand.pino,
  bottom: brand.pino,
  pill: brand.pino,
  onPill: brand.tiza,
};
const neutral = (p: Palette, bg: string): Field => ({
  bg,
  text: p.text,
  muted: p.textMuted,
  top: p.symbolTop,
  bottom: brand.alba,
  pill: p.primary,
  onPill: p.onPrimary,
});

export const fields: Record<'light' | 'dark', Record<FieldName, Field>> = {
  light: {
    tiza: neutral(light, light.background),
    menta: {
      bg: brand.menta,
      text: brand.tinta,
      muted: brand.pino,
      top: brand.pino,
      bottom: brand.alba,
      pill: brand.pino,
      onPill: brand.tiza,
    },
    pino,
    alba,
    velo: neutral(light, light.surfaceMuted),
  },
  dark: {
    tiza: neutral(dark, dark.background),
    menta: {
      bg: dark.primarySoft,
      text: dark.text,
      muted: brand.menta,
      top: brand.simboloClaro,
      bottom: brand.alba,
      pill: brand.menta,
      onPill: brand.tinta,
    },
    pino,
    alba,
    velo: neutral(dark, dark.surfaceMuted),
  },
};

/** Escala de espaciado en múltiplos de 4. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Radios del kit: 10 en campos, 20 en tarjetas, píldora en botones y etiquetas. `panel` es el campo de color. */
export const radius = { field: 10, md: 14, card: 20, panel: 28, pill: 999 } as const;

/** Única sombra de la marca: larga y difusa, y solo en lo que se puede tocar. */
export const touchShadow = '0 8px 20px -10px rgba(20,32,27,0.5)';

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
  /** Contadores de saldo, el círculo al moverse. */
  slow: 420,
  /** Clímax: las mitades se unen al liquidar. Único caso por encima de 450 ms. */
  climax: 900,
  /** Escala al pulsar un botón o una fila. */
  pressScale: 0.97,
  /** Fundido que sustituye a cualquier movimiento con «reducir movimiento». */
  reduced: 150,
} as const;

/**
 * Curvas con nombre (cubic-bezier). Todas «salen» rápido y aterrizan suave: nada rebota
 * salvo el encaje, que asienta con un único, pequeño rebase.
 *   reparto → las mitades se mueven cuando cambia un importe: responde ya y se posa.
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

/** Distancias del círculo, en proporción a su diámetro. */
export const circle = {
  /** Grosor de la línea que separa las mitades (como en el logo: 4/40). */
  gap: 0.1,
  /** Separación máxima entre mitades cuando algo está pendiente. */
  apart: 0.18,
  /** Desalineado horizontal máximo cuando el grupo no está al día. */
  shift: 0.12,
} as const;

/** El círculo como interfaz (`LivingCircle`), en proporción a su diámetro. */
export const livingCircle = {
  /** Al día: las mitades casi se tocan. */
  closed: 0.024,
  /** Abertura máxima, sumada a la anterior. */
  open: 0.1,
  /** Desalineado horizontal máximo. */
  shift: 0.05,
  /** Desde dónde llegan al entrar (1 = reposo). */
  arrive: 1.9,
  /** Cuánto más recorre el dedo que la mitad: se nota el peso. */
  effort: 2,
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

/** Dónde se guarda en el dispositivo el tema elegido en Perfil. */
export const THEME_KEY = 'easycounts.theme';
