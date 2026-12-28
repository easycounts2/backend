import AsyncStorage from '@react-native-async-storage/async-storage';

import { arrange, groupOrder, moveTo } from '../order';

const g = (...ids: string[]) => ids.map((id) => ({ id }));
const ids = (list: { id: string }[]) => list.map((x) => x.id).join('');

describe('arrange', () => {
  it('sin orden propio va primero donde te toca hacer algo, y el resto no se mueve', () => {
    expect(ids(arrange(g('a', 'b', 'c'), null, (x) => x.id === 'c'))).toBe('cab');
  });
  it('con orden propio manda la persona, aunque haya algo pendiente', () => {
    expect(ids(arrange(g('a', 'b', 'c'), ['b', 'c', 'a'], (x) => x.id === 'a'))).toBe('bca');
  });
  it('un grupo nuevo sale arriba, a la vista, y uno que ya no está no deja hueco', () => {
    expect(ids(arrange(g('a', 'nuevo', 'b'), ['b', 'fuera', 'a'], () => false))).toBe('nuevoba');
  });
});

describe('moveTo', () => {
  it('mueve uno y conserva los demás, sin salirse de la lista', () => {
    expect(moveTo(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a']);
    expect(moveTo(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(moveTo(['a', 'b', 'c'], 'b', 9)).toEqual(['a', 'c', 'b']);
    expect(moveTo(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveTo(['a', 'b'], 'x', 0)).toEqual(['a', 'b']);
  });
});

describe('groupOrder', () => {
  it('es de cada persona, y se puede volver al automático', async () => {
    await groupOrder.set('ana', ['b', 'a']);
    expect(await groupOrder.get('ana')).toEqual(['b', 'a']);
    expect(await groupOrder.get('bruno')).toBeNull();
    await groupOrder.clear('ana');
    expect(await groupOrder.get('ana')).toBeNull();
  });
  it('si lo guardado está roto, orden automático', async () => {
    await AsyncStorage.setItem('easycounts.ordenGrupos.ana', '{"no":');
    expect(await groupOrder.get('ana')).toBeNull();
    await AsyncStorage.setItem('easycounts.ordenGrupos.ana', '[1,2]');
    expect(await groupOrder.get('ana')).toBeNull();
  });
});
