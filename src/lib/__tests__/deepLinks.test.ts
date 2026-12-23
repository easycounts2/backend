import { parseAuthCallback } from '../deepLinks';

describe('enlaces de vuelta a la app', () => {
  it('lee el código PKCE del enlace de confirmación', () => {
    expect(parseAuthCallback('easycounts://auth/callback?code=abc-123')).toEqual({
      code: 'abc-123',
      tipo: null,
      error: null,
      errorDescription: null,
      message: null,
    });
  });

  it('lee el tipo de enlace que puso la app (recuperar contraseña)', () => {
    const p = parseAuthCallback('easycounts://auth/callback?tipo=recuperar&code=xyz');
    expect(p.code).toBe('xyz');
    expect(p.tipo).toBe('recuperar');
  });

  it('funciona con las URL de Expo Go', () => {
    expect(parseAuthCallback('exp://192.168.1.10:8081/--/auth/callback?code=c1').code).toBe('c1');
  });

  it('lee los errores que Supabase manda en el fragmento', () => {
    const p = parseAuthCallback(
      'easycounts://auth/callback#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid',
    );
    expect(p.error).toBe('otp_expired');
    expect(p.errorDescription).toBe('Email link is invalid');
    expect(p.code).toBeNull();
  });

  it('al cambiar el correo, avisa de que falta el otro enlace', () => {
    const p = parseAuthCallback('https://x.test/auth/callback?tipo=correo#message=Confirmation+link+accepted');
    expect([p.tipo, p.code, p.message]).toEqual(['correo', null, 'Confirmation link accepted']);
  });
});
