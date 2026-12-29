import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import FirstGroup from '@/app/(app)/primer-grupo';
import { t } from '@/i18n';
import { ThemeProvider } from '@/theme';

const mockCreate = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockDismiss = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    replace: (...a: unknown[]) => mockReplace(...a),
    push: (...a: unknown[]) => mockPush(...a),
    setParams: jest.fn(),
    dismissTo: (...a: unknown[]) => mockDismiss(...a),
  },
  useLocalSearchParams: () => ({}),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ session: { user: { id: 'u' } } }) }));
jest.mock('@/lib/profile', () => ({
  useProfile: () => ({ profile: { display_name: 'Ana', default_currency: 'EUR' } }),
}));
jest.mock('@/features/groups/api', () => ({
  createGroup: (...a: unknown[]) => mockCreate(...a),
  groupErrorMessage: (e: Error) => e.message,
}));
const f = t.firstGroup;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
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
  await press(f.pickOne);
  expect(screen.getByText(f.missing)).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: t.groups.kinds.piso }));
  await press(f.next);
  expect(screen.getByLabelText(f.name).props.value).toBe(t.groups.new.suggested.piso);
});

it('el sitio de la otra persona nunca lleva el nombre del grupo, y acaba invitando', async () => {
  await fireEvent.press(screen.getByRole('checkbox', { name: t.groups.kinds.piso }));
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
    clientKey: expect.stringMatching(UUID),
  });
  expect(screen.getByLabelText(`${f.and} ${f.others.piso}`)).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
  await press(f.invite);
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/grupos/[id]', params: { id: 'g1' } });
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/grupos/[id]/invitar', params: { id: 'g1' } });
});

const pick = (kind: keyof typeof t.groups.kinds) =>
  fireEvent.press(screen.getByRole('checkbox', { name: t.groups.kinds[kind] }));
const more = () => press(f.more);

it('saluda, y de entrada solo enseña lo que funciona: sin «Saltar», divisas ni Finanzas personales', async () => {
  expect(screen.getByText(f.hello('Ana'))).toBeTruthy();
  expect(screen.getAllByRole('checkbox').map((c) => c.props.accessibilityLabel)).toEqual(
    (['pareja', 'piso', 'coparentalidad'] as const).map((k) => t.groups.kinds[k]),
  );
  expect(screen.queryByText(/Saltar|divisa|Finanzas/)).toBeNull();
  await more();
  expect(screen.getAllByRole('checkbox')).toHaveLength(7);
});

it('se puede quitar lo elegido, y sin nada elegido no se sigue', async () => {
  await pick('piso');
  await pick('piso');
  await press(f.pickOne);
  expect(screen.getByText(f.missing)).toBeTruthy();
});

it('con varios, un nombre para cada uno y un grupo por cada uno', async () => {
  mockCreate.mockResolvedValueOnce('g1').mockResolvedValueOnce('g2');
  await pick('coparentalidad');
  await pick('pareja');
  await press(f.next);
  // En el orden de la pantalla, no en el de tocar.
  await fireEvent.changeText(screen.getByLabelText(t.groups.kinds.pareja), 'Nosotros');
  expect(screen.getByLabelText(t.groups.kinds.coparentalidad).props.value).toBe(t.groups.new.suggested.coparentalidad);
  await press(f.submitMany(2));
  await waitFor(() => expect(screen.getByText(f.doneMany(2))).toBeTruthy());
  expect(mockCreate.mock.calls.map(([g]) => [g.kind, g.name, g.requiresApproval])).toEqual([
    ['pareja', 'Nosotros', false],
    ['coparentalidad', t.groups.new.suggested.coparentalidad, true],
  ]);
  await press(f.seeGroups);
  expect(mockDismiss).toHaveBeenCalledWith('/');
});

it('si falla el segundo, reintentar no repite el primero', async () => {
  mockCreate.mockResolvedValueOnce('g1').mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValueOnce('g2');
  await pick('pareja');
  await pick('piso');
  await press(f.next);
  await press(f.submitMany(2));
  expect(await screen.findByText('Sin conexión')).toBeTruthy();
  expect(screen.getByText(f.nameTitle)).toBeTruthy();
  // El que ya existe no se puede cambiar aquí ni volver atrás para quitarlo.
  expect(screen.queryByLabelText(t.groups.kinds.pareja)).toBeNull();
  expect(screen.queryByRole('button', { name: f.back })).toBeNull();
  await press(f.submit);
  await waitFor(() => expect(screen.getByText(f.doneMany(2))).toBeTruthy());
  expect(mockCreate.mock.calls.map(([g]) => g.kind)).toEqual(['pareja', 'piso', 'piso']);
});

it('lo escrito a mano se respeta al volver atrás', async () => {
  await pick('piso');
  await press(f.next);
  await fireEvent.changeText(screen.getByLabelText(f.name), 'Calle Luna');
  await press(f.back);
  await pick('pareja');
  await press(f.next);
  expect(screen.getByLabelText(t.groups.kinds.piso).props.value).toBe('Calle Luna');
  expect(screen.getByLabelText(t.groups.kinds.pareja).props.value).toBe(t.groups.new.suggested.pareja);
});

it('si falla al crear, se queda en el nombre y lo explica', async () => {
  mockCreate.mockRejectedValue(new Error('Sin conexión'));
  await more();
  await pick('viaje');
  await press(f.next);
  await press(f.submit);
  expect(await screen.findByText('Sin conexión')).toBeTruthy();
  expect(screen.getByLabelText(f.name)).toBeTruthy();
  // Sin «Saltar», un fallo no puede dejar a nadie encerrado.
  await press(f.seeGroups);
  expect(mockDismiss).toHaveBeenCalledWith('/');
});

it('reintentar es el mismo envío: misma clave aunque cambie el nombre o se vuelva atrás, y una distinta por grupo', async () => {
  mockCreate.mockRejectedValueOnce(new Error('Sin conexión')).mockRejectedValueOnce(new Error('Sin conexión'));
  await pick('pareja');
  await pick('piso');
  await press(f.next);
  await press(f.submitMany(2));
  expect(await screen.findByText('Sin conexión')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText(t.groups.kinds.pareja), 'Nosotros');
  await press(f.back);
  await press(f.next);
  await press(f.submitMany(2));
  expect(await screen.findByText('Sin conexión')).toBeTruthy();
  await press(f.submitMany(2));
  await waitFor(() => expect(screen.getByText(f.doneMany(2))).toBeTruthy());
  const sent = mockCreate.mock.calls.map(([g]) => [g.kind, g.clientKey]);
  expect(sent.map(([kind]) => kind)).toEqual(['pareja', 'pareja', 'pareja', 'piso']);
  expect(sent[0][1]).toMatch(UUID);
  expect(new Set(sent.slice(0, 3).map(([, key]) => key)).size).toBe(1);
  expect(sent[3][1]).not.toBe(sent[0][1]);
});
