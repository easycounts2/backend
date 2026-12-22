import { fireEvent, render, screen } from '@testing-library/react-native';

import Join from '@/app/unirse/[token]';
import { t } from '@/i18n';
import { ThemeProvider } from '@/theme';

const TOKEN = 'Ab3_-xYz0123456789ABCDEFghijklmn';
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockJoin = jest.fn();
const mockPreview = jest.fn();
const mockAsk = jest.fn();
let mockGuest = false;
let mockSession: object | null = null;

jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: (...a: unknown[]) => mockPush(...a) },
  useLocalSearchParams: () => ({ token: TOKEN }),
}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ session: mockSession, isGuest: mockGuest, loading: false }) }));
jest.mock('@/features/groups/api', () => ({
  previewInvitation: (...a: unknown[]) => mockPreview(...a),
  joinWithInvitation: (...a: unknown[]) => mockJoin(...a),
  requestToJoin: (...a: unknown[]) => mockAsk(...a),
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
  needs_approval: false,
  request_status: null,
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
    mockGuest = false;
    mockAsk.mockResolvedValue('pending');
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

  it('con aprobación no entra: pide entrar y se queda esperando', async () => {
    mockSession = { user: { id: 'u-bruno' } };
    mockPreview.mockResolvedValue({ ...preview, needs_approval: true, unclaimed: [] });
    await renderScreen();
    expect(await screen.findByText(t.join.needsApproval('Ana'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.join.submit })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t.join.ask }));
    expect(mockAsk).toHaveBeenCalledWith(TOKEN, undefined);
    expect(await screen.findByText(t.join.pending('Ana'))).toBeTruthy();
    expect(mockJoin).not.toHaveBeenCalled();
  });

  it('un invitado sin cuenta tiene que decir quién es antes de pedir entrar', async () => {
    mockSession = { user: { id: 'u-anon' } };
    mockGuest = true;
    mockPreview.mockResolvedValue({ ...preview, needs_approval: true, unclaimed: [] });
    await renderScreen();
    await fireEvent.press(await screen.findByRole('button', { name: t.join.ask }));
    expect(screen.getByText(t.join.askNameRequired)).toBeTruthy();
    expect(mockAsk).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText(t.join.askName), ' Abuela ');
    await fireEvent.press(screen.getByRole('button', { name: t.join.ask }));
    expect(mockAsk).toHaveBeenCalledWith(TOKEN, 'Abuela');
  });

  it('si la rechazan lo dice, aunque el enlace siga activo', async () => {
    mockSession = { user: { id: 'u-bruno' } };
    mockPreview.mockResolvedValue({ ...preview, needs_approval: true, request_status: 'rejected' });
    await renderScreen();
    expect(await screen.findByText(t.join.rejected)).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.join.ask })).toBeNull();
  });
});
