/**
 * Grupos de ejemplo para probar «Movimientos». Un movimiento inventado nunca se comparte con un grupo real:
 * otras personas tendrían que aceptar un gasto que no existe y sus saldos cambiarían.
 */
import { useGroups } from '@/features/groups/hooks';
import type { Group, Member } from '@/features/groups/types';
import { t } from '@/i18n';

import { DEMO_PREFIX } from './demoProvider';
import type { BankConnection } from './types';

const SINCE = '2026-01-01T00:00:00Z';

export function demoGroups(userId: string): Group[] {
  const s = t.movements.sample;
  const group = (key: string, name: string, kind: Group['kind'], others: readonly string[]): Group => {
    const id = `${DEMO_PREFIX}${key}`;
    const member = (i: number, display_name: string, user_id: string | null): Member => ({
      id: `${id}-${i}`,
      group_id: id,
      user_id,
      display_name,
      role: i === 0 ? 'owner' : 'member',
      joined_at: SINCE,
      left_at: null,
    });
    return {
      id,
      name,
      kind,
      currency: 'EUR',
      requires_approval: true,
      archived_at: null,
      created_at: SINCE,
      members: [member(0, t.groups.you, userId), ...others.map((n, i) => member(i + 1, n, null))],
    };
  };
  return [group('piso', s.flat, 'piso', s.flatPeople), group('viaje', s.trip, 'viaje', s.tripPeople)];
}

/** Con qué grupos se puede compartir: los tuyos con un banco de verdad; los de ejemplo, en la demostración. */
export function useShareGroups(bank: { connection: BankConnection | null; userId: string | null }) {
  const real = useGroups();
  const demo = bank.connection?.mode === 'demo' && bank.userId ? demoGroups(bank.userId) : null;
  const data = demo ?? real.data;
  // El nombre también vale para lo que se compartió con un grupo real antes de que la demostración fuera cerrada.
  const nameOf = (id: string) => [...data, ...real.data].find((g) => g.id === id)?.name ?? '—';
  return { data, loading: demo ? false : real.loading, nameOf };
}
