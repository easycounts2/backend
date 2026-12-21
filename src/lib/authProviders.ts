/**
 * Qué accesos sociales están activos de verdad en Supabase (Apple, Google).
 * Así la app no enseña un botón que falla mientras faltan las credenciales del proveedor.
 * Se lee de /auth/v1/settings con la clave pública; si no se puede leer, no se muestra ninguno.
 */
import { useEffect, useState } from 'react';

import { env, isBackendConfigured } from './env';

export type SocialProviders = { apple: boolean; google: boolean };

export const NO_PROVIDERS: SocialProviders = { apple: false, google: false };

/** Interpreta la respuesta de /auth/v1/settings. */
export function parseProviders(settings: unknown): SocialProviders {
  const external = (settings as { external?: Record<string, unknown> } | null)?.external;
  return { apple: external?.apple === true, google: external?.google === true };
}

let cache: Promise<SocialProviders> | null = null;

export function fetchProviders(): Promise<SocialProviders> {
  if (!isBackendConfigured) return Promise.resolve(NO_PROVIDERS);
  cache ??= fetch(`${env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: env.EXPO_PUBLIC_SUPABASE_ANON_KEY! },
  })
    .then((r) => (r.ok ? r.json() : null))
    .then(parseProviders)
    .catch(() => {
      cache = null;
      return NO_PROVIDERS;
    });
  return cache;
}

export function useSocialProviders(): SocialProviders {
  const [providers, setProviders] = useState<SocialProviders>(NO_PROVIDERS);
  useEffect(() => {
    let alive = true;
    void fetchProviders().then((p) => {
      if (alive) setProviders(p);
    });
    return () => {
      alive = false;
    };
  }, []);
  return providers;
}
