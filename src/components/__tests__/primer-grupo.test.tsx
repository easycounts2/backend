import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import FirstGroup from '@/app/(app)/primer-grupo';
import { t } from '@/i18n';
import { ThemeProvider } from '@/theme';

const mockCreate = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    replace: (...a: unknown[]) => mockReplace(...a),
    push: (...a: unknown[]) => mockPush(...a),
    setParams: jest.fn(),
    dismissTo: jest.fn(),
  },
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ session: { user: { id: 'u' } } }) }));
jest.mock('@/lib/profile', () => ({
  useProfile: () => ({ profile: { display_name: 'Ana', default_currency: 'EUR' } }),
}));
jest.mock('@/features/groups/api', () => ({
  createGroup: (...a: unknown[]) => mockCreate(...a),
  groupErrorMessage: (e: Error) => e.message,
}));
const f = t.firstGroup;
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(async () => {
  jest.clearAllMocks();
  mockCreate.mockResolvedValue('g1');
  await render(
    <ThemeProvider>
      <FirstGroup />
    </ThemeProvider>,
  );
});

it('una decisión por pantalla: primero con quién, después el nombre, ya sugerido', async () => {
  expect(screen.queryByLabelText(f.name)).toBeNull();
  await press(f.next);
  expect(screen.getByText(f.missing)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: t.groups.kinds.piso }));
  await press(f.next);
  expect(screen.getByLabelText(f.name).props.value).toBe(t.groups.new.suggested.piso);
});

it('el sitio de la otra persona nunca lleva el nombre del grupo, y acaba invitando', async () => {
  await fireEvent.press(screen.getByRole('radio', { name: t.groups.kinds.piso }));
  await press(f.next);
  await fireEvent.changeText(screen.getByLabelText(f.name), 'Calle Luna');
  expect(screen.getByLabelText(`${f.and} ${f.others.piso}`)).toBeTruthy();
  await press(f.submit);
  await waitFor(() => expect(screen.getByText(f.doneTitle('Calle Luna'))).toBeTruthy());
  expect(mockCreate).toHaveBeenCalledWith({
    name: 'Calle Luna',
    kind: 'piso',
    currency: 'EUR',
    requiresApproval: false,
  });
  expect(screen.getByLabelText(`${f.and} ${f.others.piso}`)).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
  await press(f.invite);
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/grupos/[id]', params: { id: 'g1' } });
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/grupos/[id]/invitar', params: { id: 'g1' } });
});

it('la sugerencia cambia con el tipo, pero lo escrito a mano se respeta', async () => {
  await fireEvent.press(screen.getByRole('radio', { name: t.groups.kinds.piso }));
  await fireEvent.press(screen.getByRole('radio', { name: t.groups.kinds.familia }));
  await press(f.next);
  expect(screen.getByLabelText(f.name).props.value).toBe(t.groups.new.suggested.familia);
  await fireEvent.changeText(screen.getByLabelText(f.name), 'Los Pérez');
  await press(f.back);
  await fireEvent.press(screen.getByRole('radio', { name: t.groups.kinds.viaje }));
  await press(f.next);
  expect(screen.getByLabelText(f.name).props.value).toBe('Los Pérez');
});

it('si falla al crear, se queda en el nombre y lo explica', async () => {
  mockCreate.mockRejectedValue(new Error('Sin conexión'));
  await fireEvent.press(screen.getByRole('radio', { name: t.groups.kinds.viaje }));
  await press(f.next);
  await press(f.submit);
  expect(await screen.findByText('Sin conexión')).toBeTruthy();
  expect(screen.getByLabelText(f.name)).toBeTruthy();
});
