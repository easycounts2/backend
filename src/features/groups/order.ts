/**
 * El orden de «Tus grupos» lo decide cada persona y vive en su dispositivo: no se envía a nadie.
 * Mientras no lo cambie, va primero donde le toca hacer algo.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (userId: string) => `easycounts.ordenGrupos.${userId}`;

export const groupOrder = {
  async get(userId: string): Promise<string[] | null> {
    try {
      const saved: unknown = JSON.parse((await AsyncStorage.getItem(key(userId))) ?? 'null');
      return Array.isArray(saved) && saved.every((x) => typeof x === 'string') ? saved : null;
    } catch {
      return null;
    }
  },
  set: (userId: string, ids: readonly string[]) => AsyncStorage.setItem(key(userId), JSON.stringify(ids)),
  clear: (userId: string) => AsyncStorage.removeItem(key(userId)),
};

/** Los grupos en el orden de la persona. Los que no conoce van arriba: un grupo nuevo no se esconde al final. */
export function arrange<T extends { id: string }>(
  groups: readonly T[],
  order: readonly string[] | null,
  mine: (g: T) => boolean,
): T[] {
  const rank = order ? (g: T) => order.indexOf(g.id) : (g: T) => (mine(g) ? 0 : 1);
  return [...groups].sort((a, b) => rank(a) - rank(b));
}

/** Lleva `id` al puesto `to` y corre a los demás. También en el hilo de interfaz, mientras se arrastra. */
export function moveTo(ids: readonly string[], id: string, to: number): string[] {
  'worklet';
  if (!ids.includes(id)) return [...ids];
  const rest = ids.filter((x) => x !== id);
  const at = Math.min(rest.length, Math.max(0, to));
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}
