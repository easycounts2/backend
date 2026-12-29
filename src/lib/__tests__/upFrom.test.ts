import { upFrom } from '../upFrom';

describe('upFrom: a dónde sube «Volver» sin historial', () => {
  it('una pantalla del grupo vuelve al grupo', () => {
    expect(upFrom('grupos/[id]/saldos', { id: 'g1' })).toBe('/grupos/g1');
    expect(upFrom('grupos/[id]/gasto/[expenseId]', { id: 'g1', expenseId: 'e1' })).toBe('/grupos/g1');
  });
  it('el grupo vuelve a la lista de grupos', () => {
    expect(upFrom('grupos/[id]/index', { id: 'g1' })).toBe('/');
  });
  it('movimientos cuelga de Actividad, por donde se entra', () => {
    expect(upFrom('movimientos/index', undefined)).toBe('/actividad');
  });
  it('perfil y movimientos vuelven a su pantalla', () => {
    expect(upFrom('perfil/borrar-cuenta', undefined)).toBe('/perfil');
    expect(upFrom('movimientos/reglas', undefined)).toBe('/movimientos');
  });
  it('cualquier otra cosa vuelve al inicio', () => {
    expect(upFrom('grupos/nuevo', undefined)).toBe('/');
  });
});
