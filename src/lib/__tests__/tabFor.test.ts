import { addingExpense, groupIn, tabFor, withoutBar } from '../tabFor';

describe('el menú fijo', () => {
  it.each([
    ['/', 'groups'],
    ['/grupos/abc/gasto/nuevo', 'groups'],
    ['/gasto', 'groups'],
    ['/unirse/token', 'groups'],
    ['/calendario', 'calendar'],
    ['/finanzas', 'profile'],
    ['/finanzas/apunte', 'profile'],
    ['/finanzas', 'profile'],
    ['/actividad', 'activity'],
    ['/movimientos/reglas', 'groups'],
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
  it('«+» apunta en el grupo abierto y no se abre sobre sí mismo', () => {
    const id = '3f0c8c1e-0000-4000-8000-000000000001';
    expect(groupIn(`/grupos/${id}`)).toBe(id);
    expect(groupIn(`/grupos/${id}/saldos`)).toBe(id);
    expect(groupIn('/grupos/nuevo')).toBeNull();
    expect(groupIn('/actividad')).toBeNull();
    expect(addingExpense(`/grupos/${id}/gasto/nuevo`)).toBe(true);
    expect(addingExpense('/gasto')).toBe(true);
    expect(addingExpense(`/grupos/${id}/gasto/${id}`)).toBe(false);
  });
});
