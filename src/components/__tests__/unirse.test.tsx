import { fireEvent, render, screen } from '@testing-library/react-native';

import Join from '@/app/unirse/[token]';
import { t } from '@/i18n/es';
import { ThemeProvider } from '@/theme';

const TOKEN = 'Ab3_-xYz0123456789ABCDEFghijklmn';
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockJoin = jest.fn();
const mockPreview = jest.fn();
let mockSession: object | null = null;

jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: (...a: unknown[]) => mockPush(...a) },
  useLocalSearchParams: () => ({ token: TOKEN }),
}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ session: mockSession, loading: false }) }));
jest.mock('@/features/groups/api', () => ({
  previewInvitation: (...a: unknown[]) => mockPreview(...a),
  joinWithInvitation: (...a: unknown[]) => mockJoin(...a),
  groupErrorMessage: (e: Error) => e.message,
}));
const preview = {
  group_id: 'g1',
  group_name: 'Piso Malasaña',
  group_kind: 'piso',
  currency: 'EUR',
  role: 'member',
  invited_by: 'Ana',
  members: 2,
  status: 'valida',
  already_member: false,
  unclaimed: [{ id: 'm-bruno', display_name: 'Bruno' }],
};

const renderScreen = () =>
  render(
    <ThemeProvider>
      <Join />
    </ThemeProvider>,
  );

describe('unirse con un enlace', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPreview.mockResolvedValue(preview);
    mockJoin.mockResolvedValue('g1');
  });

  it('sin sesión enseña el grupo y manda a registrarse guardando el enlace', async () => {
    mockSession = null;
    await renderScreen();
    expect(await screen.findByText('Piso Malasaña')).toBeTruthy();
    expect(screen.getByText(t.join.by('Ana'))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t.join.signUp }));
    expect(mockPush).toHaveBeenCalledWith('/registro');
    expect(mockJoin).not.toHaveBeenCalled();
  });

  it('con sesión, reclama a "Bruno" y entra en el grupo', async () => {
    mockSession = { user: { id: 'u-bruno' } };
    await renderScreen();
    await fireEvent.press(await screen.findByRole('radio', { name: 'Bruno' }));
    await fireEvent.press(screen.getByRole('button', { name: t.join.submit }));
    expect(mockJoin).toHaveBeenCalledWith(TOKEN, 'm-bruno');
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/grupos/[id]', params: { id: 'g1' } });
  });

  it('un enlace caducado lo explica y no deja unirse', async () => {
    mockSession = { user: { id: 'u-x' } };
    mockPreview.mockResolvedValue({ ...preview, status: 'caducada' });
    await renderScreen();
    expect(await screen.findByText(t.join.status.caducada)).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.join.submit })).toBeNull();
  });
});
