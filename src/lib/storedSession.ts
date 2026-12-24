import type { Session } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { env } from './env';
import { secureStorage } from './secureStorage';

/** Solo el navegador lo sabe al momento. Si dice que sí hay red, puede equivocarse; si dice que no, no. */
export const isOffline = () => Platform.OS === 'web' && globalThis.navigator?.onLine === false;

/**
 * La sesión tal y como está guardada, aunque haya caducado. Supabase no la entrega sin haberla renovado antes, y
 * sin red eso tarda medio minuto y acaba en la pantalla de entrar. Sirve para enseñar lo guardado en este
 * dispositivo: el servidor sigue exigiendo una sesión válida para todo lo demás.
 */
export async function storedSession(): Promise<Session | null> {
  try {
    // La misma clave que usa Supabase por defecto.
    const key = `sb-${new URL(env.EXPO_PUBLIC_SUPABASE_URL!).hostname.split('.')[0]}-auth-token`;
    const raw = await secureStorage.getItem(key);
    const s = raw ? (JSON.parse(raw) as Session) : null;
    return s?.refresh_token && s.user?.id ? s : null;
  } catch {
    return null;
  }
}
