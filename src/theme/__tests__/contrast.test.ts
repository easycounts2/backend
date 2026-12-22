import { type FieldName, fields, palettes } from '../tokens';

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
] as const;

describe.each(['light', 'dark'] as const)('contraste en modo %s', (scheme) => {
  it.each(PAIRS)('%s sobre %s cumple AA (4,5:1)', (fg, bg) => {
    const p = palettes[scheme];
    expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(['light', 'dark'] as const)('campos de color en modo %s', (scheme) => {
  it.each(Object.keys(fields.light) as FieldName[])('%s: todo el texto cumple AA (4,5:1)', (name) => {
    const f = fields[scheme][name];
    expect(contrast(f.text, f.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(f.muted, f.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(f.onPill, f.pill)).toBeGreaterThanOrEqual(4.5);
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
