/**
 * Estado de la conexión y de la bandeja, guardado SOLO en este dispositivo.
 * Los movimientos no se guardan en ningún sitio: los de demo se generan aquí y los reales se piden al banco cada vez,
 * pasan por la función `banco` sin guardarse y viven en memoria.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { emptyInbox, type InboxState } from './rules';
import type { ShareRule } from './shareRules';
import type { BankConnection } from './types';

const key = (userId: string, what: string) => `easycounts.bank.${userId}.${what}`;

async function read<T>(k: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const bankStore = {
  getConnection: (userId: string) => read<BankConnection | null>(key(userId, 'connection'), null),
  setConnection: (userId: string, c: BankConnection) =>
    AsyncStorage.setItem(key(userId, 'connection'), JSON.stringify(c)),
  getInbox: (userId: string) => read<InboxState>(key(userId, 'inbox'), emptyInbox),
  setInbox: (userId: string, s: InboxState) => AsyncStorage.setItem(key(userId, 'inbox'), JSON.stringify(s)),
  getRules: (userId: string) => read<ShareRule[]>(key(userId, 'rules'), []),
  setRules: (userId: string, r: ShareRule[]) => AsyncStorage.setItem(key(userId, 'rules'), JSON.stringify(r)),
  /** Desconectar borra del dispositivo la conexión, la bandeja y las reglas. Los gastos ya compartidos siguen en sus grupos. */
  async clear(userId: string) {
    await AsyncStorage.multiRemove([key(userId, 'connection'), key(userId, 'inbox'), key(userId, 'rules')]);
  },
};

/** Cambios en la bandeja leyendo lo último guardado (evita pisar cambios de otra pantalla). */
export async function updateInbox(userId: string, fn: (s: InboxState) => InboxState): Promise<InboxState> {
  const next = fn(await bankStore.getInbox(userId));
  await bankStore.setInbox(userId, next);
  return next;
}
