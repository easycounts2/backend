/**
 * Lee lo que Supabase añade al volver a la app desde un enlace de email o desde Apple/Google:
 *   easycounts://auth/callback?code=…            (PKCE, lo normal)
 *   easycounts://auth/callback#error=…&error_description=…
 * También funciona con las URL de Expo Go (exp://…/--/auth/callback?code=…).
 */
export interface AuthCallbackParams {
  code: string | null;
  tipo: string | null;
  error: string | null;
  errorDescription: string | null;
  /** Aviso de Supabase: al cambiar el correo, «falta confirmar el enlace del otro correo». */
  message: string | null;
}

function readParams(part: string | undefined): URLSearchParams {
  return new URLSearchParams(part ?? '');
}

export function parseAuthCallback(url: string): AuthCallbackParams {
  const [beforeHash, hash] = url.split('#', 2);
  const query = beforeHash.includes('?') ? beforeHash.slice(beforeHash.indexOf('?') + 1) : '';
  const q = readParams(query);
  const h = readParams(hash);
  const get = (k: string) => q.get(k) ?? h.get(k);
  return {
    code: get('code'),
    tipo: get('tipo'),
    error: get('error_code') ?? get('error'),
    errorDescription: get('error_description'),
    message: get('message'),
  };
}
