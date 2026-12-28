import { bankErrorCode, finishConnection, liveProvider, revokeBeforeLeaving } from '../live';

const mockInvoke = jest.fn();
let mockOn: boolean | null = null;
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: async () => ({ data: mockOn }), functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } },
}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({}) }));

const movimiento = { id: 'm1', cuenta: 'c1', fecha: '2027-01-02', concepto: 'LUZ', centimos: -6350, divisa: 'EUR' };
const bien = (data: unknown) => Promise.resolve({ data, error: null });
const mal = (fallo: string) => Promise.resolve({ data: null, error: { context: { json: async () => ({ fallo }) } } });

beforeEach(() => mockInvoke.mockReset());

it('la vuelta duplicada de Android canjea el permiso una sola vez', async () => {
  mockInvoke.mockReturnValue(
    bien({ conexion: { permiso: 'p', banco: 'B', caduca: '2027-07-01T00:00:00Z', cuentas: [] } }),
  );
  const [a, b] = await Promise.all([finishConnection('e1', 'c'), finishConnection('e1', 'c')]);
  expect(a).toBe(b);
  expect(mockInvoke).toHaveBeenCalledTimes(1);
});

it('cada pantalla no vuelve a preguntar al banco, salvo que lo pida la persona', async () => {
  mockInvoke.mockReturnValue(bien({ movimientos: [movimiento] }));
  const p = liveProvider('ana');
  const [tx] = await p.fetchTransactions(['c1'], '2026-12-01');
  expect(tx).toMatchObject({ id: 'm1', accountId: 'c1', amountCents: -6350, rawConcept: 'LUZ' });
  await p.fetchTransactions(['c1'], '2026-12-01');
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  await p.fetchTransactions(['c1'], '2026-12-01', true);
  expect(mockInvoke).toHaveBeenCalledTimes(2);
  // Otra persona en el mismo móvil no ve lo leído por la primera.
  await liveProvider('bruno').fetchTransactions(['c1'], '2026-12-01');
  expect(mockInvoke).toHaveBeenCalledTimes(3);
});

it('un fallo no se recuerda y llega con su código', async () => {
  const p = liveProvider('eva');
  mockInvoke.mockReturnValueOnce(mal('demasiadas'));
  await expect(p.fetchTransactions(['c1'], '2026-12-01')).rejects.toMatchObject({ code: 'demasiadas' });
  mockInvoke.mockReturnValueOnce(bien({ movimientos: [] }));
  await expect(p.fetchTransactions(['c1'], '2026-12-01')).resolves.toEqual([]);
});

it('llegar al tope de la semana no borra lo que ya se había leído', async () => {
  mockInvoke.mockReturnValueOnce(bien({ movimientos: [movimiento] }));
  const p = liveProvider('tope');
  await p.fetchTransactions(['c1'], '2026-12-01');
  mockInvoke.mockReturnValueOnce(mal('semana'));
  await expect(p.fetchTransactions(['c1'], '2026-12-01', true)).rejects.toMatchObject({ code: 'semana' });
  await expect(p.fetchTransactions(['c1'], '2026-12-01')).resolves.toHaveLength(1);
});

it('un código que no se conoce se cuenta como un fallo del banco', () => {
  expect(bankErrorCode('lo que sea')).toBe('proveedor');
  expect(bankErrorCode(new Error('IBAN ES12'))).toBe('proveedor');
});

it('al borrar la cuenta solo se llama al banco si está encendido', async () => {
  mockInvoke.mockReturnValue(bien({ confirmado: true }));
  await revokeBeforeLeaving('ana'); // sin migrar, la consulta no devuelve nada
  mockOn = false;
  await revokeBeforeLeaving('ana');
  expect(mockInvoke).not.toHaveBeenCalled();
  mockOn = true;
  await revokeBeforeLeaving('ana');
  expect(mockInvoke).toHaveBeenCalledTimes(1);
});
