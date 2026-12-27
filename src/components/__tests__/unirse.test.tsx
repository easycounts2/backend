import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Join from '@/app/unirse/[token]';
import { pendingInvite } from '@/features/groups/invites';
import { t } from '@/i18n';
import { AGE_PENDING } from '@/lib/legal';
import { ThemeProvider } from '@/theme';

const TOKEN = 'Ab3_-xYz0123456789ABCDEFghijklmn';
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockJoin = jest.fn();
const mockPreview = jest.fn();
const mockAsk = jest.fn();
const mockGuestIn = jest.fn();
let mockGuest = false;
let mockSession: object | null = null;

jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: (...a: unknown[]) => mockPush(...a) },
  useLocalSearchParams: () => ({ token: TOKEN }),
  useFocusEffect: (f: () => void) => jest.requireActual('react').useEffect(f, [f]),
}));
jest.mock('@/lib/guest', () => ({ signInAsGuest: (...a: unknown[]) => mockGuestIn(...a) }));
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

  const typeName = async (n: string) => fireEvent.changeText(await screen.findByLabelText(t.join.askName), n);
  const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

  const adult = async () => fireEvent.press(await screen.findByRole('checkbox', { name: t.consent.age }));

  it('sin cuenta entra con su nombre, la edad y un botón', async () => {
    mockSession = null;
    mockPreview.mockResolvedValue({ ...preview, unclaimed: [] });
    await renderScreen();
    expect(await screen.findByText(t.join.invite('Piso Malasaña'))).toBeTruthy();
    await typeName(' Bruno ');
    await adult();
    await press(t.join.submit);
    expect(mockGuestIn).toHaveBeenCalledWith('Bruno', undefined);
    expect(mockJoin).toHaveBeenCalledWith(TOKEN, null, 'Bruno');
    expect(await screen.findByText(t.join.inside)).toBeTruthy();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith({ pathname: '/grupos/[id]', params: { id: 'g1' } }));
  });

  it('sin nombre no crea nada y dice qué falta', async () => {
    mockSession = null;
    await renderScreen();
    await press(t.join.submit);
    expect(screen.getByText(t.join.askNameRequired)).toBeTruthy();
    expect(mockGuestIn).not.toHaveBeenCalled();
  });

  it('sin decir que tiene 18 años o más no crea nada, y dice qué falta', async () => {
    mockSession = null;
    await renderScreen();
    await typeName('Bruno');
    await press(t.join.submit);
    expect(screen.getByText(t.consent.ageRequired)).toBeTruthy();
    expect(mockGuestIn).not.toHaveBeenCalled();
  });

  it('con sesión pero sin haber dicho la edad, guarda la invitación y va a preguntarla', async () => {
    mockSession = { user: { id: 'u-bruno' } };
    mockJoin.mockRejectedValueOnce({ code: AGE_PENDING, message: 'x' });
    await renderScreen();
    expect(await screen.findByRole('button', { name: t.join.submit })).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await press(t.join.submit);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
    expect(await pendingInvite.take()).toBe(TOKEN);
  });

  it('si ya le habían apuntado, se lo propone pero no lo da por hecho', async () => {
    mockSession = null;
    mockPreview.mockResolvedValueOnce({ ...preview, unclaimed: [] });
    await renderScreen();
    await typeName('bruno');
    await adult();
    await press(t.join.submit);
    expect((await screen.findByRole('radio', { name: 'Bruno' })).props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(mockJoin).not.toHaveBeenCalled();
    await press(t.join.submit);
    expect(mockJoin).toHaveBeenCalledWith(TOKEN, 'm-bruno', 'bruno');
  });

  it('si algo falla a medias lo dice y deja repetir', async () => {
    mockSession = null;
    mockPreview.mockResolvedValue({ ...preview, unclaimed: [] });
    mockJoin.mockRejectedValueOnce(new Error('Sin red'));
    await renderScreen();
    await typeName('Bruno');
    await adult();
    await press(t.join.submit);
    expect(await screen.findByText('Sin red')).toBeTruthy();
    await press(t.join.submit);
    expect(mockJoin).toHaveBeenCalledTimes(2);
  });

  it('quien ya tiene cuenta puede entrar con ella', async () => {
    mockSession = null;
    await renderScreen();
    await press(t.join.signIn);
    expect(mockPush).toHaveBeenCalledWith('/acceso');
    expect(mockGuestIn).not.toHaveBeenCalled();
  });

  it('con sesión, reclama a "Bruno" y entra en el grupo', async () => {
    mockSession = { user: { id: 'u-bruno' } };
    await renderScreen();
    await fireEvent.press(await screen.findByRole('radio', { name: 'Bruno' }));
    await fireEvent.press(screen.getByRole('button', { name: t.join.submit }));
    expect(mockJoin).toHaveBeenCalledWith(TOKEN, 'm-bruno', undefined);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith({ pathname: '/grupos/[id]', params: { id: 'g1' } }));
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

  it('esperando el sí, entra solo en cuanto le aceptan', async () => {
    jest.useFakeTimers();
    try {
      mockSession = { user: { id: 'u-bruno' } };
      mockPreview.mockResolvedValue({ ...preview, needs_approval: true, unclaimed: [], request_status: 'pending' });
      await renderScreen();
      await act(() => jest.advanceTimersByTimeAsync(3100));
      expect(screen.getByText(t.join.asked)).toBeTruthy();
      expect(mockReplace).not.toHaveBeenCalled();
      mockPreview.mockResolvedValue({ ...preview, already_member: true, request_status: 'accepted' });
      await act(() => jest.advanceTimersByTimeAsync(3100));
      expect(screen.getByText(t.join.inside)).toBeTruthy();
      await act(() => jest.advanceTimersByTimeAsync(1000));
      expect(mockReplace).toHaveBeenCalledWith({ pathname: '/grupos/[id]', params: { id: 'g1' } });
    } finally {
      jest.useRealTimers();
    }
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
