import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useBank } from '../hooks';
import { bankStore } from '../store';

const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } } }));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ session: { user: { id: 'ana' } } }) }));
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));

const conexion = {
  permit: 'p1',
  mode: 'live' as const,
  institutionName: 'Mi banco',
  accounts: [{ id: 'c1', name: 'Nómina', last4: '1111', currency: 'EUR' }],
  selectedAccountIds: ['c1'],
  consentGrantedAt: '2026-12-27T00:00:00Z',
  consentExpiresAt: '2099-01-01T00:00:00Z',
  lastSyncAt: null,
  lastError: null,
};
const guardado = async () => (await AsyncStorage.getAllKeys()).filter((k) => k.endsWith('.connection'));

beforeEach(async () => {
  await AsyncStorage.clear();
  mockInvoke.mockReset();
  await bankStore.setConnection('ana', conexion);
});

it('desconectar mientras se lee el banco no lo vuelve a dejar conectado', async () => {
  let llega = (_: unknown) => undefined as void;
  mockInvoke.mockImplementation((_: string, { body }: { body: { accion: string } }) =>
    body.accion === 'movimientos'
      ? new Promise((done) => (llega = done as typeof llega))
      : Promise.resolve({ data: { confirmado: true }, error: null }),
  );
  const { result } = await renderHook(() => useBank());
  await waitFor(() => expect(result.current.syncing).toBe(true));
  await act(async () => void (await result.current.disconnect()));
  await act(async () => llega({ data: { movimientos: [] }, error: null }));
  expect(result.current.connection).toBeNull();
  expect(await guardado()).toEqual([]);
});

it('si el permiso ya no vale en este móvil, lo que toca es renovar', async () => {
  mockInvoke.mockResolvedValue({ data: null, error: { context: { json: async () => ({ fallo: 'caducado' }) } } });
  const { result } = await renderHook(() => useBank());
  await waitFor(() => expect(new Date(result.current.connection!.consentExpiresAt) <= new Date()).toBe(true));
  expect(result.current.connection!.lastError).toBeNull();
});

it('al cerrar sesión no quedan el banco ni las cuentas en el dispositivo', async () => {
  await bankStore.setRules('ana', []);
  await bankStore.signedOut('ana');
  expect(await guardado()).toEqual([]);
  expect((await AsyncStorage.getAllKeys()).length).toBe(1);
});
