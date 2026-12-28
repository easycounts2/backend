/**
 * Apuntar un gasto sin pasar antes por un grupo: desde el inicio, la búsqueda o un acceso directo.
 * Propone el último grupo usado en este dispositivo; siempre se ve y se cambia antes de guardar.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

import { canWrite, myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';

export type EntryFrom = 'home' | 'search' | 'activity' | 'shortcut';

const key = (userId: string) => `easycounts.ultimoGrupo.${userId}`;

export const lastGroup = {
  get: (userId: string) => AsyncStorage.getItem(key(userId)).catch(() => null),
  set: (userId: string, groupId: string) => AsyncStorage.setItem(key(userId), groupId).catch(() => undefined),
};

/** Grupos donde esta persona puede apuntar: ni archivados, ni como observadora, ni sin cuenta. */
export function writableGroups(groups: readonly Group[], userId: string | null | undefined, guest = false): Group[] {
  return groups.filter((g) => !g.archived_at && canWrite(myMember(g, userId ?? null)?.role, guest));
}

/** El último usado, si aún se puede escribir en él; si no, el creado más recientemente. */
export function proposeGroup(writable: readonly Group[], last: string | null): Group | null {
  return (
    writable.find((g) => g.id === last) ??
    [...writable].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ??
    null
  );
}

export interface Carry {
  description?: string;
  amount?: string;
}

/**
 * Lo ya escrito pasa de una pantalla a otra en memoria, nunca en la dirección: un concepto o un importe no
 * pueden quedar en el historial del navegador.
 */
let carried: (Carry & { groupId: string }) | null = null;
export const carry = {
  put: (groupId: string, what: Carry) => void (carried = { ...what, groupId }),
  peek: (groupId: string): Carry | null => (carried?.groupId === groupId ? carried : null),
  clear: () => void (carried = null),
};

export function openExpense(groupId: string, from: EntryFrom, what: Carry = {}, how: 'push' | 'replace' = 'push') {
  carry.put(groupId, what);
  router[how]({ pathname: '/grupos/[id]/gasto/nuevo', params: { id: groupId, desde: from } });
}
