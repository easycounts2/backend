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
  // La guardada primero: sin red, Supabase tarda medio minuto en rendirse, y aquí solo hace falta saber de quién es.
  const uid = ((await storedSession()) ?? (await supabase.auth.getSession()).data.session)?.user.id;
  if (uid !== owner) {
    memory.clear();
    owner = uid ?? null;
  }
  return uid ? `${PREFIX}${uid}.${key}` : null;
}

/** Con una red que no contesta (metro, wifi de hotel), cuánto se espera antes de enseñar la copia. */
const PATIENCE = 8000;

/**
 * Carga con red y guarda copia; si la red falla o no contesta y hay copia, devuelve la copia con su fecha.
 * Cualquier otro error se lanza tal cual.
 */
export async function loadWithCache<T>(
  key: string,
  load: () => Promise<T>,
  /** Lo que llegó cuando ya se enseñaba la copia. */
  onLate?: (data: T) => void,
  patience = PATIENCE,
): Promise<{ data: T; offlineSince: string | null }> {
  const k = await userKey(key).catch(() => null);
  const raw = k ? await AsyncStorage.getItem(k).catch(() => null) : null;
  const copy = () => {
    const c = JSON.parse(raw!) as Cached<T>;
    return { data: c.data, offlineSince: c.savedAt };
  };
  // Si el navegador ya sabe que no hay red, no se hace esperar a nadie.
  if (raw && isOffline()) return copy();
  const fresh = (async () => {
    try {
      const data = await load();
      if (k) {
        remember(key, data);
        const saved = JSON.stringify({ data, savedAt: new Date().toISOString() });
        await AsyncStorage.setItem(k, saved).catch(() => undefined);
      }
      return { data, offlineSince: null };
    } catch (e) {
      if (!isNetworkError(e)) forget(key);
      if (!raw || !isNetworkError(e)) throw e;
      return copy();
    }
  })();
  if (!raw) return fresh;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<{ data: T; offlineSince: string }>((r) => {
    timer = setTimeout(() => {
      r(copy());
      fresh.then(
        (f) => (f.offlineSince ? undefined : onLate?.(f.data)),
        () => undefined,
      );
    }, patience);
  });
  return Promise.race([fresh, late]).finally(() => clearTimeout(timer));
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
