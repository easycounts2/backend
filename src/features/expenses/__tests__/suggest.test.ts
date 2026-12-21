import { remember, suggestCategory, wordsOf } from '../suggest';

describe('categoría sugerida', () => {
  it('reconoce comercios y conceptos habituales, con o sin tildes', () => {
    expect(suggestCategory('Mercadona Valencia')).toEqual({
      category: 'supermercado',
      reason: 'keyword',
      word: 'mercadona',
    });
    expect(suggestCategory('Factura de la LUZ')?.category).toBe('casa');
    expect(suggestCategory('Farmacia')?.category).toBe('salud');
    expect(suggestCategory('Matrícula del cole')?.category).toBe('educacion');
  });

  it('prefiere frases de dos palabras y no confunde trozos de palabra', () => {
    expect(suggestCategory('Uber Eats viernes')?.category).toBe('restaurantes');
    expect(suggestCategory('Uber al aeropuerto')?.category).toBe('transporte');
    // "barco" no es "bar"; "diana" no es "dia".
    expect(suggestCategory('Paseo en barco')).toBeNull();
    expect(suggestCategory('Diana')).toBeNull();
  });

  it('lo que elegiste antes manda sobre la lista', () => {
    const memory = remember({}, 'Mercadona', 'casa');
    expect(suggestCategory('mercadona', memory)).toEqual({ category: 'casa', reason: 'memory', word: 'mercadona' });
  });

  it('sin concepto o con números sueltos no sugiere', () => {
    expect(suggestCategory('')).toBeNull();
    expect(suggestCategory('12')).toBeNull();
    expect(wordsOf('Pago 2026 de la luz')).toEqual(['pago', 'luz']);
  });

  it('la memoria tiene tope y olvida lo más antiguo', () => {
    let m = {};
    for (let i = 0; i < 10; i++) m = remember(m, `palabra${String.fromCharCode(97 + i)}x`, 'ocio', 5);
    expect(Object.keys(m)).toHaveLength(5);
    expect(Object.keys(m)[0]).toBe('palabrafx');
  });
});
