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
 * Movimiento. Duraciones cortas y una sola familia de curvas: la app responde, no "baila".
 * Con "reducir movimiento" activo, los componentes saltan al estado final (ver src/lib/motion.ts).
 */
export const motion = {
  /** Pulsaciones, cambios de color. */
  fast: 140,
  /** Aparecer, desaparecer, reordenar. */
  base: 220,
  /** Contadores de saldo y el símbolo al cuadrar. */
  slow: 480,
  /** Escala al pulsar un botón o una fila. */
  pressScale: 0.97,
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
