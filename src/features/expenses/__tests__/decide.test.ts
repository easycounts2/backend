import { decideExpense } from '../api';

const mockRpc = jest.fn();
const mockGuest = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock('@/lib/guest', () => ({ isGuestSession: () => mockGuest() }));

describe('decidir un gasto', () => {
  beforeEach(() => mockRpc.mockReset().mockResolvedValue({ data: 'accepted', error: null }));

  it.each([
    [false, 'decidir_gasto'],
    [true, 'decidir_gasto_invitado'],
  ])('manda la versión que se está viendo (invitado: %s)', async (guest, fn) => {
    mockGuest.mockResolvedValue(guest);
    await decideExpense({ id: 'g1', version: 3 }, true);
    expect(mockRpc).toHaveBeenCalledWith(
      fn,
      expect.objectContaining({ p_expense: 'g1', p_accept: true, p_version: 3 }),
    );
  });

  it('si el gasto cambió, el rechazo del servidor llega a la pantalla', async () => {
    mockGuest.mockResolvedValue(false);
    mockRpc.mockResolvedValue({ data: null, error: { code: '22023', message: 'Este gasto ha cambiado' } });
    await expect(decideExpense({ id: 'g1', version: 1 }, true)).rejects.toMatchObject({ code: '22023' });
  });
});
