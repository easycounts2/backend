import { en } from '../en';
import { es } from '../es';
import { localeFor, percentText, pickLang } from '../index';

function shape(v: unknown): unknown {
  if (typeof v === 'function') return `fn${v.length}`;
  if (Array.isArray(v)) return v.map(shape);
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, shape((v as Record<string, unknown>)[k])]),
    );
  }
  return typeof v;
}

function strings(v: unknown, path = ''): [string, string][] {
  if (typeof v === 'string') return [[path, v]];
  if (v && typeof v === 'object') {
    return Object.entries(v).flatMap(([k, x]) => strings(x, `${path}.${k}`));
  }
  return [];
}

describe('idiomas', () => {
  it('el inglés tiene exactamente las mismas claves y funciones que el castellano', () => {
    expect(shape(en)).toEqual(shape(es));
  });
  it('no hay textos vacíos en inglés donde el castellano tiene texto', () => {
    const esText = new Map(strings(es));
    const empty = strings(en).filter(([p, s]) => s === '' && esText.get(p) !== '');
    expect(empty).toEqual([]);
  });
  it('las funciones devuelven texto en los dos idiomas', () => {
    expect(en.groups.members(1)).toBe('1 person');
    expect(es.groups.members(3)).toBe('3 personas');
    expect(en.expenses.balances.pays('Ana', 'Leo')).toBe('Ana pays Leo');
  });
  it('el inglés no lleva importes ni porcentajes a la española', () => {
    const bad = strings(en).filter(([, s]) => /\d,\d{2}(?!\d)|\d\s?€|\d\s%/.test(s));
    expect(bad).toEqual([]);
    expect(localeFor('en')).toBe('en-GB');
    expect(percentText(42, 'en')).toBe('42%');
    expect(percentText(42, 'es')).toBe('42\u00a0%');
  });
  it('elige idioma por el móvil: castellano por defecto', () => {
    expect(pickLang(['en'])).toBe('en');
    expect(pickLang(['es', 'en'])).toBe('es');
    expect(pickLang(['ca'])).toBe('es');
    expect(pickLang(['fr', 'en'])).toBe('en');
    expect(pickLang(['de'])).toBe('es');
    expect(pickLang([])).toBe('es');
  });
});
