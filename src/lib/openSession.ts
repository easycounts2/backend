import type { Session } from '@supabase/supabase-js';

interface Deps {
  /** Entrega la sesión renovada, o `null` si no hay o no se ha podido renovar. */
  fresh: () => Promise<Session | null>;
  stored: () => Promise<Session | null>;
  offline: boolean;
  /** Cuánto se espera a la red antes de abrir con lo guardado. */
  patience?: number;
}

/** Con qué sesión se abre la app. Si Supabase da la sesión por muerta, la borra, y aquí tampoco aparece. */
export async function openSession({ fresh, stored, offline, patience = 4000 }: Deps): Promise<Session | null> {
  if (offline) return stored();
  const late = new Promise<undefined>((r) => setTimeout(() => r(undefined), patience));
  const s = await Promise.race([fresh().catch(() => null), late]);
  return s ?? stored();
}
