/**
 * Traduce los errores de Supabase Auth a mensajes claros en castellano.
 * Se basa en `code` (estable) y, si no lo hay, en el texto del mensaje.
 */
import { t } from '@/i18n/es';

interface AuthLikeError {
  code?: string | null;
  message?: string | null;
  status?: number | null;
  name?: string | null;
}

const byCode: Record<string, string> = {
  invalid_credentials: t.auth.errors.invalidCredentials,
  email_not_confirmed: t.auth.errors.emailNotConfirmed,
  user_already_exists: t.auth.errors.userExists,
  email_exists: t.auth.errors.userExists,
  weak_password: t.auth.errors.weakPassword,
  same_password: t.auth.errors.samePassword,
  over_email_send_rate_limit: t.auth.errors.rateLimit,
  over_request_rate_limit: t.auth.errors.rateLimit,
  provider_disabled: t.auth.errors.providerDisabled,
  email_provider_disabled: t.auth.errors.providerDisabled,
  oauth_provider_not_supported: t.auth.errors.providerDisabled,
};

export function authErrorMessage(error: unknown): string {
  if (!error) return t.auth.errors.unknown;
  const e = error as AuthLikeError;
  if (e.code && byCode[e.code]) return byCode[e.code];

  const msg = (e.message ?? '').toLowerCase();
  if (msg.includes('invalid login credentials')) return t.auth.errors.invalidCredentials;
  if (msg.includes('email not confirmed')) return t.auth.errors.emailNotConfirmed;
  if (msg.includes('already registered')) return t.auth.errors.userExists;
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider'))
    return t.auth.errors.providerDisabled;
  if (e.status === 429 || msg.includes('rate limit')) return t.auth.errors.rateLimit;
  if (e.name === 'AuthRetryableFetchError' || msg.includes('network request failed') || msg.includes('fetch failed')) {
    return t.auth.errors.network;
  }
  return t.auth.errors.unknown;
}

/** El usuario cerró la ventana de Apple/Google: no es un error que haya que mostrar. */
export function isCancellation(error: unknown): boolean {
  const e = error as AuthLikeError & { code?: string };
  return e?.code === 'ERR_REQUEST_CANCELED' || e?.code === 'ERR_CANCELED' || e?.name === 'CancelledError';
}
