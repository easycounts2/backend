import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import Settings from '@/app/(app)/grupos/[id]/ajustes';
import ExpenseDetail from '@/app/(app)/grupos/[id]/gasto/[expenseId]';
import ExpenseForm from '@/app/(app)/grupos/[id]/gasto/nuevo';
import Group from '@/app/(app)/grupos/[id]/index';
import Invite from '@/app/(app)/grupos/[id]/invitar';
import MemberDetail from '@/app/(app)/grupos/[id]/miembro/[memberId]';
import { t } from '@/i18n';
import { ThemeProvider } from '@/theme';

const mockGetGroup = jest.fn();
const mockGetExpense = jest.fn();
let mockExpenseId: string | undefined;

jest.mock('expo-router', () => ({
  router: { canGoBack: () => false, replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: 'g1', memberId: 'm1', expenseId: mockExpenseId }),
  usePathname: () => '/grupos/g1',
  usePreventRemove: () => () => undefined,
  useFocusEffect: (f: () => void) => jest.requireActual('react').useEffect(f, [f]),
}));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, isGuest: false, loading: false }),
}));
jest.mock('@/lib/offlineCache', () => ({
  peek: () => null,
  remember: () => undefined,
  loadWithCache: async (_k: string, load: () => Promise<unknown>) => ({ data: await load(), offlineSince: null }),
}));
jest.mock('@/features/groups/api', () => ({
  getGroup: (...a: unknown[]) => mockGetGroup(...a),
  listInvitations: async () => [],
  groupErrorMessage: (e: Error) => e.message,
}));
jest.mock('@/features/expenses/api', () => ({
  ...jest.requireActual('@/features/expenses/api'),
  getExpense: (...a: unknown[]) => mockGetExpense(...a),
  expenseErrorMessage: (e: Error) => e.message,
}));

const screens: [string, ComponentType, string?][] = [
  ['el grupo', Group],
  ['los ajustes', Settings],
  ['invitar', Invite],
  ['una persona', MemberDetail],
  ['un gasto nuevo', ExpenseForm],
  ['un gasto', ExpenseDetail, 'e1'],
];

describe.each(screens)('sin conexión, %s', (_name, Screen, expenseId) => {
  it('dice qué pasa, deja reintentar y no afirma que no exista', async () => {
    mockExpenseId = expenseId;
    mockGetExpense.mockReset().mockResolvedValue(null);
    mockGetGroup.mockReset().mockRejectedValue(new Error('Sin conexión'));
    await act(async () => {
      render(
        <ThemeProvider>
          <Screen />
        </ThemeProvider>,
      );
    });
    expect(screen.getByText('Sin conexión')).toBeTruthy();
    expect(screen.queryByText(t.groups.detail.notFound)).toBeNull();
    expect(screen.queryByText(t.groups.detail.readOnly)).toBeNull();

    const before = mockGetGroup.mock.calls.length;
    mockGetGroup.mockReturnValue(new Promise(() => undefined));
    await act(async () => {
      fireEvent.press(screen.getByText(t.common.retry));
    });
    expect(mockGetGroup.mock.calls.length).toBe(before + 1);
    // Mientras llega la respuesta: carga, no «no existe».
    expect(screen.queryByText(t.groups.detail.notFound)).toBeNull();
    expect(screen.queryByText(t.common.retry)).toBeNull();
  });
});

it('editar un gasto que no se puede cargar no se queda cargando para siempre', async () => {
  mockExpenseId = 'e1';
  mockGetExpense.mockReset().mockRejectedValue(new Error('Sin conexión'));
  mockGetGroup.mockReset().mockResolvedValue({
    id: 'g1',
    name: 'Piso',
    kind: 'piso',
    currency: 'EUR',
    archived_at: null,
    requires_approval: false,
    members: [{ id: 'm1', user_id: 'u1', display_name: 'Ana', role: 'owner', left_at: null }],
  });
  await act(async () => {
    render(
      <ThemeProvider>
        <ExpenseForm />
      </ThemeProvider>,
    );
  });
  expect(screen.getByText('Sin conexión')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText(t.common.retry));
  });
  expect(mockGetExpense).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Sin conexión')).toBeTruthy();
});
