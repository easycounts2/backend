/**
 * Lectura sin conexión: la última copia de cada pantalla de consulta (grupos, gastos y saldos)
 * se guarda en este dispositivo, separada por cuenta. Solo se usa si falla la RED; un error de
 * permisos (p. ej. te han sacado del grupo) nunca enseña la copia antigua.
 * Cerrar sesión o borrar la cuenta borra todas las copias de este dispositivo.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { isOffline, storedSession } from './storedSession';
import { supabase } from './supabase';

const PREFIX = 'easycounts.cache.';

export interface Cached<T> {
  data: T;
  savedAt: string;
}

/** Errores de red de fetch en web, iOS y Android (no de permisos ni de validación). */
export function isNetworkError(e: unknown): boolean {
  const msg = String((e as { message?: string } | null)?.message ?? e ?? '').toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('load failed') ||
    msg.includes('networkerror') ||
    msg.includes('the internet connection appears to be offline')
  );
}

/**
 * Lo último que se ha visto en esta sesión, solo en memoria: al entrar en una pantalla se enseña
 * al momento y se refresca por detrás. Va por cuenta y desaparece al cerrar sesión.
 */
const memory = new Map<string, unknown>();
let owner: string | null = null;

export function peek<T>(key: string): T | null {
  return owner ? ((memory.get(`${owner}.${key}`) as T | undefined) ?? null) : null;
}

export function remember(key: string, data: unknown): void {
  if (owner) memory.set(`${owner}.${key}`, data);
}

/** Un permiso retirado manda sobre lo que se recordaba. */
export function forget(key: string): void {
  if (owner) memory.delete(`${owner}.${key}`);
}

async function userKey(key: string): Promise<string | null> {
  if (!supabase) return null;
  // Sin red, la sesión caducada no se puede renovar: vale la guardada para saber de quién son las copias.
  const uid = isOffline()
    ? (await storedSession())?.user.id
    : ((await supabase.auth.getSession()).data.session ?? (await storedSession()))?.user.id;
  if (uid !== owner) {
    memory.clear();
    owner = uid ?? null;
  }
  return uid ? `${PREFIX}${uid}.${key}` : null;
}

/**
 * Carga con red y guarda copia; si la red falla y hay copia, devuelve la copia con su fecha.
 * Cualquier otro error se lanza tal cual.
 */
export async function loadWithCache<T>(
  key: string,
  load: () => Promise<T>,
): Promise<{ data: T; offlineSince: string | null }> {
  const k = await userKey(key).catch(() => null);
  const saved = async (): Promise<{ data: T; offlineSince: string } | null> => {
    const raw = k ? await AsyncStorage.getItem(k).catch(() => null) : null;
    if (!raw) return null;
    const copy = JSON.parse(raw) as Cached<T>;
    return { data: copy.data, offlineSince: copy.savedAt };
  };
  // Si el navegador ya sabe que no hay red, no se hace esperar a nadie.
  const copy = isOffline() ? await saved() : null;
  if (copy) return copy;
  try {
    const data = await load();
    if (k) remember(key, data);
    if (k)
      await AsyncStorage.setItem(k, JSON.stringify({ data, savedAt: new Date().toISOString() })).catch(() => undefined);
    return { data, offlineSince: null };
  } catch (e) {
    if (!isNetworkError(e)) forget(key);
    const old = isNetworkError(e) ? await saved() : null;
    if (!old) throw e;
    return old;
  }
}

/** Borra todas las copias de este dispositivo (al cerrar sesión o borrar la cuenta). */
export async function clearOfflineCache(): Promise<void> {
  memory.clear();
  owner = null;
  const keys = (await AsyncStorage.getAllKeys().catch(() => [] as readonly string[])).filter((k) =>
    k.startsWith(PREFIX),
  );
  if (keys.length) await AsyncStorage.multiRemove(keys).catch(() => undefined);
}
