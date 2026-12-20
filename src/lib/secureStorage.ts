/**
 * Almacén de la sesión.
 * - iOS/Android: Keychain / Keystore cifrados (expo-secure-store). SecureStore recomienda
 *   no superar 2 KB por valor y un token de Supabase puede pasar de ahí, así que lo
 *   guardamos troceado.
 * - Web: localStorage (solo para desarrollo; la web pública no tendrá acceso bancario).
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const CHUNK = 1800;
const countKey = (key: string) => `${key}__n`;
const chunkKey = (key: string, i: number) => `${key}__${i}`;
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

export const secureStorage = {
  async getItem(rawKey: string): Promise<string | null> {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(rawKey) ?? null;
    const key = safe(rawKey);
    const n = Number(await SecureStore.getItemAsync(countKey(key)));
    if (!n) return null;
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(chunkKey(key, i))));
    return parts.some((p) => p === null) ? null : parts.join('');
  },

  async setItem(rawKey: string, value: string): Promise<void> {
    if (Platform.OS === 'web') return void globalThis.localStorage?.setItem(rawKey, value);
    const key = safe(rawKey);
    await this.removeItem(rawKey);
    const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g')) ?? [''];
    await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(chunkKey(key, i), p)));
    await SecureStore.setItemAsync(countKey(key), String(parts.length));
  },

  async removeItem(rawKey: string): Promise<void> {
    if (Platform.OS === 'web') return void globalThis.localStorage?.removeItem(rawKey);
    const key = safe(rawKey);
    const n = Number(await SecureStore.getItemAsync(countKey(key)));
    await Promise.all(Array.from({ length: n || 0 }, (_, i) => SecureStore.deleteItemAsync(chunkKey(key, i))));
    await SecureStore.deleteItemAsync(countKey(key));
  },
};
