import { applyStarter, checkTone } from '../calmWriting';

describe('ayuda de redacción tranquila', () => {
  it('no molesta con un texto normal', () => {
    expect(checkTone('Creo que el ticket era de 42 €, ¿lo revisas?')).toBeNull();
    expect(checkTone('OK')).toBeNull();
  });

  it('detecta reproches, gritos y exclamaciones', () => {
    expect(checkTone('Siempre haces lo mismo')?.words).toEqual(['siempre']);
    expect(checkTone('Es TU CULPA')?.words).toEqual(['tu culpa']);
    expect(checkTone('ESTO NO ES ASÍ DE NINGUNA MANERA')?.shouting).toBe(true);
    expect(checkTone('No!!')?.exclaiming).toBe(true);
  });

  it('no confunde trozos de palabra', () => {
    // "ratatouille" contiene "rata", "nunca" no está en "nuncamas"
    expect(checkTone('Cena de ratatouille')).toBeNull();
  });

  it('la frase de arranque no pisa lo escrito ni se repite', () => {
    expect(applyStarter('', '¿Me pasas el ticket?')).toBe('¿Me pasas el ticket?');
    expect(applyStarter('es de ayer', '¿Me pasas el ticket?')).toBe('¿Me pasas el ticket? es de ayer');
    expect(applyStarter('¿Me pasas el ticket?', '¿Me pasas el ticket?')).toBe('¿Me pasas el ticket?');
  });
});
