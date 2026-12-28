import { act, fireEvent, render, screen } from '@testing-library/react-native';

import GroupAgreement from '@/app/(app)/grupos/[id]/acuerdo';
import { t } from '@/i18n';
import { ThemeProvider } from '@/theme';

const mockPush = jest.fn();
const mockAgree = jest.fn();
const mockRules = jest.fn();
let mockGuest = false;

jest.mock('expo-router', () => ({
  router: { canGoBack: () => false, replace: jest.fn(), push: (...a: unknown[]) => mockPush(...a), back: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: 'g1' }),
  usePathname: () => '/grupos/g1/acuerdo',
  useFocusEffect: (f: () => void) => jest.requireActual('react').useEffect(f, [f]),
}));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ session: { user: { id: 'u-bruno' } }, isGuest: mockGuest, loading: false }),
}));
jest.mock('@/lib/offlineCache', () => ({
  peek: () => null,
  remember: () => undefined,
  loadWithCache: async (_k: string, load: () => Promise<unknown>) => ({ data: await load(), offlineSince: null }),
}));
const mockMember = (id: string, user_id: string, display_name: string, role: string) => ({
  id,
  user_id,
  display_name,
  role,
  left_at: null,
});
jest.mock('@/features/groups/api', () => ({
  getGroup: async () => ({
    id: 'g1',
    name: 'Piso',
    currency: 'EUR',
    archived_at: null,
    members: [mockMember('m-ana', 'u-ana', 'Ana', 'owner'), mockMember('m-bruno', 'u-bruno', 'Bruno', 'member')],
  }),
  groupErrorMessage: (e: Error) => e.message,
}));
jest.mock('@/features/expenses/api', () => ({
  getAgreement: async () => ({ required: true, hash: 'h1', items: [{ rule: null, missing: ['m-bruno'] }] }),
  listRules: (...a: unknown[]) => mockRules(...a),
  agreeRules: (...a: unknown[]) => mockAgree(...a),
  expenseErrorMessage: (e: Error) => e.message,
}));

const open = async () => {
  await act(async () => {
    render(
      <ThemeProvider>
        <GroupAgreement />
      </ThemeProvider>,
    );
  });
};

describe('contar sin preguntar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAgree.mockResolvedValue(undefined);
    // Tope: si la pantalla recarga sin fin, la prueba falla en vez de colgarse.
    let left = 20;
    mockRules.mockImplementation(() => (left-- > 0 ? Promise.resolve([]) : new Promise(() => undefined)));
  });

  it('pide las reglas una vez al abrir, no sin parar', async () => {
    mockGuest = false;
    await open();
    expect(mockRules).toHaveBeenCalledTimes(1);
  });

  it('con cuenta se acepta lo que se está viendo', async () => {
    mockGuest = false;
    await open();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: t.expenses.agreement.agree }));
    });
    expect(mockAgree).toHaveBeenCalledWith('g1', true, 'h1');
  });

  it('sin cuenta no ofrece un botón que el servidor va a rechazar: dice por qué y lleva a crearla', async () => {
    mockGuest = true;
    await open();
    expect(screen.queryByRole('button', { name: t.expenses.agreement.agree })).toBeNull();
    expect(screen.getByText(/hace falta una cuenta/)).toBeTruthy();
    expect(screen.getByRole('button', { name: t.expenses.agreement.later })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: t.guest.create }));
    expect(mockPush).toHaveBeenCalledWith('/perfil/crear-cuenta');
    expect(mockAgree).not.toHaveBeenCalled();
  });
});
