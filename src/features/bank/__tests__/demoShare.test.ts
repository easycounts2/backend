import AsyncStorage from '@react-native-async-storage/async-storage';

import { deleteExpense, saveExpense } from '@/features/expenses/api';
import type { Group } from '@/features/groups/types';

import { demoGroups } from '../demoGroups';
import { demoTransactions } from '../demoProvider';
import { shareTransaction, unshareTransaction } from '../share';
import { bankStore } from '../store';

jest.mock('@/features/expenses/api', () => ({ saveExpense: jest.fn(async () => 'real'), deleteExpense: jest.fn() }));
jest.mock('@/features/groups/hooks', () => ({ useGroups: jest.fn() }));

const tx = demoTransactions(new Date('2026-12-21')).find((x) => x.amountCents < 0)!;
const [flat] = demoGroups('u1');
const realGroup: Group = { ...flat, id: '7b0c6f0e-0000-4000-8000-000000000001' };

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('un movimiento de ejemplo no sale del dispositivo', () => {
  it('compartirlo y deshacerlo no llama al servidor', async () => {
    const r = await shareTransaction({ tx, group: flat, userId: 'u1' });
    expect(r.inbox.shared[tx.id].groupId).toBe(flat.id);
    const after = await unshareTransaction('u1', tx.id, r.expenseId, 'prueba');
    expect(after.shared[tx.id]).toBeUndefined();
    expect(saveExpense).not.toHaveBeenCalled();
    expect(deleteExpense).not.toHaveBeenCalled();
  });

  it('no se puede compartir con un grupo real, ni uno real con un grupo de ejemplo', async () => {
    await expect(shareTransaction({ tx, group: realGroup, userId: 'u1' })).rejects.toThrow();
    await expect(shareTransaction({ tx: { ...tx, id: 'banco-1' }, group: flat, userId: 'u1' })).rejects.toThrow();
    expect(saveExpense).not.toHaveBeenCalled();
    expect((await bankStore.getInbox('u1')).shared).toEqual({});
  });

  it('un movimiento real con un grupo real sigue guardándose en el servidor', async () => {
    const r = await shareTransaction({ tx: { ...tx, id: 'banco-1' }, group: realGroup, userId: 'u1' });
    expect(r.expenseId).toBe('real');
    expect(saveExpense).toHaveBeenCalledTimes(1);
  });
});

describe('un movimiento se reparte como un gasto apuntado a mano', () => {
  const [a, b, c] = realGroup.members;
  const cents = (parts: { amount_cents: number }[]) => parts.map((x) => x.amount_cents);
  const share = async (group: Group, amountCents: number) => {
    await shareTransaction({ tx: { ...tx, id: 'banco-1', amountCents }, group, userId: 'u1' });
    return (saveExpense as jest.Mock).mock.calls[0][0];
  };

  it('con el reparto acordado del grupo, sin perder un céntimo', async () => {
    const pair = {
      ...realGroup,
      members: [
        { ...a, default_basis_points: 7000 },
        { ...b, default_basis_points: 3000 },
      ],
    };
    const sent = await share(pair, -1001);
    expect(sent.split).toBe('percent');
    expect(sent.payers).toEqual([{ member_id: a.id, amount_cents: 1001 }]);
    expect(cents(sent.shares)).toEqual([701, 300]);
    expect(sent.shares.map((x: { weight: number }) => x.weight)).toEqual([7000, 3000]);
  });

  it('a partes iguales si no hay acuerdo o está a medias', async () => {
    const half = { ...realGroup, members: [{ ...a, default_basis_points: 7000 }, b, c] };
    const sent = await share(half, -1000);
    expect(sent.split).toBe('equal');
    expect(cents(sent.shares).reduce((x, y) => x + y)).toBe(1000);
    expect(Math.max(...cents(sent.shares)) - Math.min(...cents(sent.shares))).toBeLessThanOrEqual(1);
  });

  it('quien solo observa no entra en el reparto', async () => {
    const watched = { ...realGroup, members: [a, b, { ...c, role: 'observer' as const }] };
    expect((await share(watched, -1000)).shares).toHaveLength(2);
  });
});
