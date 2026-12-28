import type { Group } from '@/features/groups/types';

import { carry, proposeGroup, writableGroups } from '../entry';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() } }));

const group = (id: string, role: string, extra: Partial<Group> = {}) =>
  ({
    id,
    archived_at: null,
    created_at: `2026-0${id.length}-01`,
    members: [{ id: `m-${id}`, user_id: 'u', role, left_at: null }],
    ...extra,
  }) as unknown as Group;

describe('en qué grupo se propone apuntar', () => {
  const a = group('a', 'owner');
  const bb = group('bb', 'member');
  const ver = group('ccc', 'observer');
  const viejo = group('dddd', 'owner', { archived_at: '2026-01-01' });

  it('solo donde se puede escribir', () => {
    expect(writableGroups([a, bb, ver, viejo], 'u').map((g) => g.id)).toEqual(['a', 'bb']);
    expect(writableGroups([a, bb], 'u', true)).toEqual([]);
    expect(writableGroups([a], 'otra')).toEqual([]);
  });

  it('el último usado; si ya no vale, el más nuevo; si no hay, ninguno', () => {
    expect(proposeGroup([a, bb], 'a')?.id).toBe('a');
    expect(proposeGroup([a, bb], 'dddd')?.id).toBe('bb');
    expect(proposeGroup([], 'a')).toBeNull();
  });

  it('lo escrito solo llega al grupo al que iba', () => {
    carry.put('a', { description: 'Taxi' });
    expect(carry.peek('bb')).toBeNull();
    expect(carry.peek('a')?.description).toBe('Taxi');
    carry.clear();
    expect(carry.peek('a')).toBeNull();
  });
});
