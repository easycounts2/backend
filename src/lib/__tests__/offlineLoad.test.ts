import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadWithCache } from '../offlineCache';
import { isOffline } from '../storedSession';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../supabase', () => ({ supabase: {} }));
jest.mock('../storedSession', () => ({
  isOffline: jest.fn(() => false),
  storedSession: async () => ({ user: { id: 'u1' } }),
}));

const never = () => new Promise<string>(() => undefined);
const offline = (v: boolean) => (isOffline as jest.Mock).mockReturnValue(v);

describe('cargar con copia', () => {
  beforeEach(async () => {
    offline(false);
    await AsyncStorage.clear();
    await loadWithCache('grupo', async () => 'copia');
  });

  it('con red, lo nuevo', async () => {
    expect(await loadWithCache('grupo', async () => 'nuevo')).toEqual({ data: 'nuevo', offlineSince: null });
  });

  it('sin red, la copia sin preguntar al servidor', async () => {
    offline(true);
    const load = jest.fn(never);
    const r = await loadWithCache('grupo', load);
    expect(r.data).toBe('copia');
    expect(r.offlineSince).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
  });

  it('con una red que no contesta, la copia al cabo de un rato; sin copia, se sigue esperando', async () => {
    expect((await loadWithCache('grupo', never, undefined, 5)).data).toBe('copia');
    const pending = loadWithCache('otro', never, undefined, 5);
    const wait = new Promise((r) => setTimeout(() => r('esperando'), 40));
    expect(await Promise.race([pending, wait])).toBe('esperando');
  });

  it('lo que llega tarde se enseña al llegar, y queda como copia', async () => {
    const slow = () => new Promise<string>((r) => setTimeout(() => r('nuevo'), 30));
    const late = jest.fn();
    expect((await loadWithCache('grupo', slow, late, 5)).data).toBe('copia');
    await new Promise((r) => setTimeout(r, 60));
    expect(late).toHaveBeenCalledWith('nuevo');
    expect((await loadWithCache('grupo', never, undefined, 5)).data).toBe('nuevo');
  });

  it('un permiso retirado nunca enseña la copia', async () => {
    const out = async () => {
      throw { code: '42501', message: 'No perteneces a este grupo' };
    };
    await expect(loadWithCache('grupo', out)).rejects.toMatchObject({ code: '42501' });
  });
});
