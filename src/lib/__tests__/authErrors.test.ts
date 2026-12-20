import { t } from '@/i18n/es';

import { authErrorMessage, isCancellation } from '../authErrors';

describe('mensajes de error de acceso', () => {
  it('usa el código de Supabase cuando lo hay', () => {
    expect(authErrorMessage({ code: 'invalid_credentials', message: 'x' })).toBe(t.auth.errors.invalidCredentials);
    expect(authErrorMessage({ code: 'user_already_exists' })).toBe(t.auth.errors.userExists);
    expect(authErrorMessage({ code: 'weak_password' })).toBe(t.auth.errors.weakPassword);
  });

  it('cae al texto del mensaje en versiones antiguas', () => {
    expect(authErrorMessage({ message: 'Invalid login credentials' })).toBe(t.auth.errors.invalidCredentials);
    expect(authErrorMessage({ message: 'Email not confirmed' })).toBe(t.auth.errors.emailNotConfirmed);
    expect(authErrorMessage({ message: 'Unsupported provider: provider is not enabled' })).toBe(
      t.auth.errors.providerDisabled,
    );
  });

  it('distingue límite de intentos y falta de conexión', () => {
    expect(authErrorMessage({ status: 429, message: 'Too many' })).toBe(t.auth.errors.rateLimit);
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', message: '' })).toBe(t.auth.errors.network);
  });

  it('no inventa: lo desconocido es un error genérico', () => {
    expect(authErrorMessage({ message: '¿?' })).toBe(t.auth.errors.unknown);
    expect(authErrorMessage(null)).toBe(t.auth.errors.unknown);
  });

  it('reconoce cuando la persona cancela Apple', () => {
    expect(isCancellation({ code: 'ERR_REQUEST_CANCELED' })).toBe(true);
    expect(isCancellation({ code: 'invalid_credentials' })).toBe(false);
  });
});
