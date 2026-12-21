/**
 * Sistema de diseño EasyCounts.
 * Fuente de verdad: presentación de marca (diciembre 2026).
 *
 * Paleta de 4 colores de marca + neutros derivados. Sin degradados, sin morado, sin azul.
 *   Pino   #1F5442  → color principal, acciones, marca
 *   Alba   #F2A25C  → acento cálido, la "otra mitad" del símbolo, avisos suaves
 *   Tinta  #14201B  → texto
 *   Tiza   #FAFAF7  → fondo
 * Tipografía: Onest (Google Fonts).
 */
import { Platform } from 'react-native';

export const brand = {
  pino: '#1F5442',
  alba: '#F2A25C',
  tinta: '#14201B',
  tiza: '#FAFAF7',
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
  | 'thumb';

const light: Record<PaletteKey, string> = {
  background: brand.tiza,
  surface: '#FFFFFF',
  surfaceMuted: '#F1F2EE',
  text: brand.tinta,
  textMuted: '#5B6B64',
  border: '#E3E7E2',
  primary: brand.pino,
  onPrimary: '#FFFFFF',
  primarySoft: '#CDE6D4',
  accent: brand.alba,
  onAccent: brand.tinta,
  accentSoft: '#FDEBDB',
  danger: '#B3261E',
  dangerSoft: '#F9DEDC',
  positive: brand.pino,
  negative: '#9A5A22',
  overlay: 'rgba(20,32,27,0.35)',
  thumb: '#FFFFFF',
};

export type Palette = Record<PaletteKey, string>;

const dark: Palette = {
  background: '#0C120F',
  surface: '#141C18',
  surfaceMuted: '#1B2520',
  text: '#EEF2EF',
  textMuted: '#9AA9A2',
  border: '#26322C',
  primary: '#7FBF9A',
  onPrimary: '#0C120F',
  primarySoft: '#1F3A2E',
  accent: brand.alba,
  onAccent: brand.tinta,
  accentSoft: '#3A2A1B',
  danger: '#F2B8B5',
  dangerSoft: '#3B1D1B',
  positive: '#7FBF9A',
  negative: '#F2A25C',
  overlay: 'rgba(0,0,0,0.5)',
  thumb: '#FFFFFF',
};

export const palettes = { light, dark } as const;

/** Escala de espaciado en múltiplos de 4. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Radios: las tarjetas son muy redondeadas (identidad), los campos algo menos. */
export const radius = { sm: 10, md: 14, lg: 18, card: 22, xl: 26, pill: 999 } as const;

/**
 * Movimiento de easycounts. Se define como los colores: con nombre propio y pocas piezas.
 * Regla: cada animación explica un cambio (repartir, aprobar, liquidar, ocultar), usa solo
 * transform y opacity, dura entre 150 y 450 ms (la liquidación, el clímax, hasta 900 ms) y se
 * puede interrumpir. Con «reducir movimiento» todo salta al estado final con un fundido corto
 * (ver src/lib/motion.ts). Catálogo completo: docs/DISENO.md.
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

/** Distancias del círculo, en proporción a su diámetro. */
export const circle = {
  /** Grosor de la línea que separa las mitades (como en el logo: 4/40). */
  gap: 0.1,
  /** Separación máxima entre mitades cuando algo está pendiente. */
  apart: 0.18,
  /** Desalineado horizontal máximo cuando el grupo no está al día. */
  shift: 0.12,
} as const;

export const fonts = {
  regular: 'Onest_400Regular',
  medium: 'Onest_500Medium',
  semibold: 'Onest_600SemiBold',
  bold: 'Onest_700Bold',
} as const;

/** Escala tipográfica. Los importes usan cifras tabulares para que no "bailen". */
export const type = {
  display: { fontFamily: fonts.bold, fontSize: 36, lineHeight: 40, letterSpacing: -1.2 },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 32, letterSpacing: -0.8 },
  heading: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 24, letterSpacing: -0.4 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.5,
    textTransform: 'uppercase' as const,
  },
  amount: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums' as const] },
} as const;

export type TypeVariant = keyof typeof type;

/** Tamaño mínimo de zona táctil (Apple HIG 44 pt, Material 48 dp). */
export const touchTarget = Platform.select({ android: 48, default: 44 });
