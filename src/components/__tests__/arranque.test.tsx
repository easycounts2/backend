import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import RootLayout, { ErrorBoundary } from '@/app/_layout';
import Help from '@/app/ayuda';
import MemberDetail from '@/app/(app)/grupos/[id]/miembro/[memberId]';
import Join from '@/app/unirse/[token]';
import { t } from '@/i18n';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ThemeProvider } from '@/theme';

let mockFonts: [boolean, Error | null] = [true, null];
const mockSession = jest.fn();
const mockPreview = jest.fn();
const mockChangeRole = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => {
  /* eslint-disable react/display-name */
  const Stack = () => {
    const { Text: T } = jest.requireActual('react-native');
    return <T>dentro</T>;
  };
  Stack.Screen = () => null;
  Stack.Protected = () => null;
  return {
    Stack,
    router: { canGoBack: () => false, replace: jest.fn(), push: jest.fn(), back: jest.fn() },
    useLocalSearchParams: () => mockParams,
    usePathname: () => '/',
    useSegments: () => [],
    useFocusEffect: (f: () => void) => jest.requireActual('react').useEffect(f, [f]),
  };
});
jest.mock('@expo-google-fonts/onest', () => ({ useFonts: () => mockFonts }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), loadAsync: async () => undefined }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock('@/lib/push', () => ({ disablePush: async () => undefined, usePush: () => ({}) }));
jest.mock('@/features/film', () => ({ FilmBridge: () => null }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => mockSession(),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  },
}));
jest.mock('@/lib/offlineCache', () => ({
  peek: () => null,
  remember: () => undefined,
  clearOfflineCache: async () => undefined,
  loadWithCache: async (_k: string, load: () => Promise<unknown>) => ({ data: await load(), offlineSince: null }),
}));
jest.mock('@/features/groups/api', () => ({
  ...jest.requireActual('@/features/groups/api'),
  previewInvitation: (...a: unknown[]) => mockPreview(...a),
  changeRole: (...a: unknown[]) => mockChangeRole(...a),
  getGroup: async () => ({
    id: 'g1',
    name: 'Piso',
    kind: 'piso',
    currency: 'EUR',
    archived_at: null,
    members: [
      { id: 'm1', group_id: 'g1', user_id: 'u1', display_name: 'Ana', role: 'owner', left_at: null },
      { id: 'm2', group_id: 'g1', user_id: 'u2', display_name: 'Bruno', role: 'member', left_at: null },
    ],
  }),
}));

const show = (ui: React.ReactElement) => act(async () => void render(<ThemeProvider>{ui}</ThemeProvider>));
const inAuth = (ui: React.ReactElement) => show(<AuthProvider>{ui}</AuthProvider>);

beforeEach(() => {
  mockFonts = [true, null];
  mockSession.mockReset().mockResolvedValue({ data: { session: null } });
  mockPreview.mockReset().mockResolvedValue(null);
  mockChangeRole.mockReset().mockResolvedValue(undefined);
  mockParams = {};
});

it('si la letra no se descarga, la app se abre igual', async () => {
  mockFonts = [false, new Error('sin red')];
  await act(async () => void render(<RootLayout />));
  expect(screen.getByText('dentro')).toBeTruthy();
});

it('si no se puede leer la sesión guardada, deja de cargar', async () => {
  mockSession.mockRejectedValue(new Error('almacén bloqueado'));
  const Probe = () => <Text>{useAuth().loading ? 'cargando' : 'listo'}</Text>;
  await inAuth(<Probe />);
  expect(screen.getByText('listo')).toBeTruthy();
});

it('un fallo al pintar enseña qué pasa y deja reintentar', async () => {
  const retry = jest.fn(async () => undefined);
  await act(async () => void render(<ErrorBoundary error={new Error('x')} retry={retry} />));
  expect(screen.getByText(t.common.crash.title)).toBeTruthy();
  fireEvent.press(screen.getByText(t.common.retry));
  expect(retry).toHaveBeenCalled();
});

const TOKEN = 'a'.repeat(43);

it('invitación que ya no vale: dice cómo seguir y hay salida', async () => {
  mockParams = { token: TOKEN };
  await inAuth(<Join />);
  expect(screen.getByText(t.join.invalid)).toBeTruthy();
  expect(screen.getByText(t.join.askAgain)).toBeTruthy();
  expect(screen.getByText(t.join.goHome)).toBeTruthy();
});

it('invitación sin conexión: deja reintentar y no la da por mala', async () => {
  mockParams = { token: TOKEN };
  mockPreview.mockRejectedValue(new TypeError('Failed to fetch'));
  await inAuth(<Join />);
  expect(screen.queryByText(t.join.askAgain)).toBeNull();
  await act(async () => void fireEvent.press(screen.getByText(t.common.retry)));
  expect(mockPreview).toHaveBeenCalledTimes(2);
});

it('ceder la propiedad pide dos toques', async () => {
  mockParams = { id: 'g1', memberId: 'm2' };
  mockSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
  await inAuth(<MemberDetail />);
  const press = () => act(async () => void fireEvent.press(screen.getByText(t.groups.member.makeOwner)));
  await press();
  expect(mockChangeRole).not.toHaveBeenCalled();
  expect(screen.getByText(t.groups.member.confirmOwner('Bruno'))).toBeTruthy();
  await press();
  expect(mockChangeRole).toHaveBeenCalledWith('m2', 'owner');
});

it('la ayuda se abre duda a duda', async () => {
  await show(<Help />);
  const { q, a } = t.help.items[0];
  expect(screen.queryByText(a)).toBeNull();
  await act(async () => void fireEvent.press(screen.getByText(q)));
  expect(screen.getByText(a)).toBeTruthy();
});
