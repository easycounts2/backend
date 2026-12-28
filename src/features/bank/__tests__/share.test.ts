import type { Group } from '@/features/groups/types';

import { nextKey, shareTransaction } from '../share';
import type { BankTransaction } from '../types';

let mockRows: { id: string; client_key: string; deleted_at: string | null }[] = [];
const mockSave = jest.fn();
jest.mock('@/lib/supabase', () => {
  const q = {
    select: () => q,
    eq: () => q,
    in: async (_: string, keys: string[]) => ({
      data: mockRows.filter((r) => keys.includes(r.client_key)),
      error: null,
    }),
  };
  return { supabase: { from: () => q } };
});
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_: string, texto: string) =>
    jest.requireActual('crypto').createHash('sha256').update(texto).digest('hex'),
  randomUUID: () => 'azar',
}));
jest.mock('@/features/expenses/api', () => ({ saveExpense: (i: unknown) => mockSave(i), deleteExpense: jest.fn() }));
jest.mock('../store', () => ({
  updateInbox: async (_: string, fn: (s: unknown) => unknown) => fn({ shared: {}, hidden: [] }),
}));

const member = (id: string) => ({ id, user_id: id, display_name: id, role: 'member', left_at: null });
const group = { id: 'g', currency: 'EUR', members: [member('ana'), member('bruno')] } as unknown as Group;
const tx: BankTransaction = {
  id: 't1',
  accountId: 'c',
  date: '2027-01-02',
  rawConcept: 'LUZ',
  amountCents: -10000,
  currency: 'EUR',
  suggestedCategory: null,
};

beforeEach(() => {
  mockRows = [];
  mockSave.mockReset().mockImplementation(async (i: { clientKey: string }) => {
    mockRows.push({ id: `e${mockRows.length + 1}`, client_key: i.clientKey, deleted_at: null });
    return `e${mockRows.length}`;
  });
});

it('un cargo en otra divisa no se apunta con el mismo número en la del grupo', async () => {
  await expect(shareTransaction({ tx: { ...tx, currency: 'USD' }, group, userId: 'ana' })).rejects.toThrow('USD');
  expect(mockSave).not.toHaveBeenCalled();
});

it('tras desconectar o desde otro móvil, el mismo cargo no se apunta dos veces', async () => {
  expect(await shareTransaction({ tx, group, userId: 'ana' })).toMatchObject({ expenseId: 'e1', already: false });
  expect(await shareTransaction({ tx, group, userId: 'ana' })).toMatchObject({ expenseId: 'e1', already: true });
  expect(mockSave).toHaveBeenCalledTimes(1);
});

it('lo que se deshizo sí se puede volver a compartir', async () => {
  await shareTransaction({ tx, group, userId: 'ana' });
  mockRows[0].deleted_at = '2027-01-03';
  expect(await shareTransaction({ tx, group, userId: 'ana' })).toMatchObject({ expenseId: 'e2', already: false });
  mockRows[1].deleted_at = '2027-01-03';
  const { key, already } = await nextKey('t1', 'g');
  expect(already).toBeNull();
  expect(mockRows.map((r) => r.client_key)).not.toContain(key);
});
