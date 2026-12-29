import { tabFor, withoutBar } from '../tabFor';

describe('el menú fijo', () => {
  it.each([
    ['/', 'groups'],
    ['/grupos/abc/gasto/nuevo', 'groups'],
    ['/gasto', 'groups'],
    ['/unirse/token', 'groups'],
    ['/actividad', 'activity'],
    ['/movimientos/reglas', 'activity'],
    ['/ajustes', 'profile'],
    ['/perfil/editar', 'profile'],
    ['/ayuda', 'profile'],
    ['/legal/privacidad', 'profile'],
  ])('en %s marca %s, y el menú está', (path, tab) => {
    expect(tabFor(path)).toBe(tab);
    expect(withoutBar(path)).toBe(false);
  });
  it.each(['/pelicula', '/primer-grupo', '/auth/callback', '/mediador/x'])('%s va sin menú', (path) =>
    expect(withoutBar(path)).toBe(true),
  );
});
