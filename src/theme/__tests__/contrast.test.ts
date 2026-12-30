import { glass, palettes } from '../tokens';

/** Contraste WCAG 2.1 entre dos colores #RRGGBB. */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// Pares texto/fondo que se usan en la app. AA para texto normal: 4,5:1.
const PAIRS = [
  ['text', 'background'],
  ['text', 'surface'],
  ['text', 'surfaceMuted'],
  ['textMuted', 'background'],
  ['textMuted', 'surface'],
  ['onPrimary', 'primary'],
  ['onAccent', 'accent'],
  ['danger', 'background'],
  ['danger', 'surface'],
  ['positive', 'surface'],
  ['negative', 'surface'],
  ['text', 'primarySoft'],
  ['text', 'accentSoft'],
  ['danger', 'dangerSoft'],
  ['onBar', 'bar'],
  ['onBarSoft', 'barSoft'],
  ['textMuted', 'surfaceMuted'],
  ['onHero', 'hero'],
  ['onHeroMuted', 'hero'],
  ['onHeroBar', 'heroBar'],
  ['primary', 'surface'],
  ['primary', 'background'],
  ['text', 'tint'],
  ['textMuted', 'tint'],
  ['textMuted', 'primarySoft'],
] as const;

describe.each(['light', 'dark'] as const)('contraste en modo %s', (scheme) => {
  it.each(PAIRS)('%s sobre %s cumple AA (4,5:1)', (fg, bg) => {
    const p = palettes[scheme];
    expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(['light', 'dark'] as const)('las barras del saldo se distinguen en modo %s', (scheme) => {
  // 3:1, lo que pide AA a un gráfico. En oscuro, la de arriba llegó a confundirse con su hueco (30/12).
  it.each([
    ['heroBar', 'hero'],
    ['balanceLow', 'hero'],
  ] as const)('%s sobre %s', (fg, bg) => {
    expect(contrast(palettes[scheme][fg], palettes[scheme][bg])).toBeGreaterThanOrEqual(3);
  });
});

describe.each(['light', 'dark'] as const)('portada con foto en modo %s', (scheme) => {
  it.each(['#FFFFFF', '#808080', '#000000'])('el texto se lee aunque la foto sea %s', (photo) => {
    const p = palettes[scheme];
    expect(contrast(p.onHero, over(p.heroVeil, photo))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.balanceLow, over(p.heroVeil, photo))).toBeGreaterThanOrEqual(1.5);
  });
});

describe('la gama es azul', () => {
  /** Tono HSL en grados; los grises casi puros no cuentan. */
  const hue = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
    if (max - min < 0.02) return null;
    const h =
      max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4;
    return (h * 60 + 360) % 360;
  };
  it.each(['light', 'dark'] as const)('%s: solo los errores y el amarillo de «debes» salen del azul', (scheme) => {
    for (const [name, value] of Object.entries(palettes[scheme])) {
      if (name.startsWith('danger') || name === 'overlay' || name === 'heroVeil' || name === 'owe') continue;
      const h = hue(value);
      if (h !== null) expect({ name, blue: h > 200 && h < 230 }).toEqual({ name, blue: true });
    }
  });
});

describe('preferencia de tema', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { resolveScheme } = require('../ThemeProvider') as typeof import('../ThemeProvider');
  it('sigue al sistema o fuerza claro/oscuro', () => {
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', null)).toBe('light');
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('dark', 'light')).toBe('dark');
  });
});

/** Lo que se ve de verdad: un rgba() encima de un color opaco. */
function over(rgba: string, below: string) {
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number);
  const mix = [r, g, b].map((c, i) => Math.round(c * a + parseInt(below.slice(1 + i * 2, 3 + i * 2), 16) * (1 - a)));
  return '#' + mix.map((c) => c.toString(16).padStart(2, '0')).join('');
}

describe.each(['light', 'dark'] as const)('cristal de la puerta en modo %s', (scheme) => {
  const p = palettes[scheme];
  const g = glass[scheme];
  it('el texto cumple AA sobre el fondo vacío', () => {
    expect(contrast(p.text, over(g.pane, p.background))).toBeGreaterThanOrEqual(4.5);
  });
});
