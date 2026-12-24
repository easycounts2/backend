import { readEnv } from '../env';

const ok = {
  EXPO_PUBLIC_SUPABASE_URL: 'https://ejemplo.supabase.co',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_clave_de_pruebas',
};

describe('readEnv', () => {
  it('sin nada configurado, arranca con los valores por defecto', () => {
    expect(readEnv({})).toEqual({
      EXPO_PUBLIC_SUPABASE_URL: undefined,
      EXPO_PUBLIC_SUPABASE_ANON_KEY: undefined,
      EXPO_PUBLIC_APP_ENV: 'development',
      EXPO_PUBLIC_WEB_URL: 'https://easycounts-web.vercel.app',
      EXPO_PUBLIC_TURNSTILE_SITE_KEY: undefined,
      EXPO_PUBLIC_CONTACT_EMAIL: undefined,
    });
  });

  it('una variable vacía cuenta como no puesta', () => {
    expect(readEnv({ EXPO_PUBLIC_WEB_URL: '', EXPO_PUBLIC_CONTACT_EMAIL: '' })).toEqual(readEnv({}));
  });

  it('respeta lo que llega bien escrito', () => {
    const todo = {
      ...ok,
      EXPO_PUBLIC_APP_ENV: 'production',
      EXPO_PUBLIC_WEB_URL: 'http://localhost:8098',
      EXPO_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
      EXPO_PUBLIC_CONTACT_EMAIL: 'hola@ejemplo.es',
    };
    expect(readEnv(todo)).toEqual(todo);
  });

  it.each([
    ['EXPO_PUBLIC_SUPABASE_URL', 'ejemplo.supabase.co'],
    ['EXPO_PUBLIC_SUPABASE_URL', 'https://con espacio.co'],
    ['EXPO_PUBLIC_SUPABASE_ANON_KEY', 'corta'],
    ['EXPO_PUBLIC_APP_ENV', 'produccion'],
    ['EXPO_PUBLIC_WEB_URL', 'javascript:alert(1)'],
    ['EXPO_PUBLIC_TURNSTILE_SITE_KEY', 'corta'],
    ['EXPO_PUBLIC_CONTACT_EMAIL', 'hola@ejemplo'],
  ])('%s mal escrita (%s) para el arranque y dice cuál es, sin enseñar el valor', (name, value) => {
    expect(() => readEnv({ ...ok, [name]: value })).toThrow(name);
    try {
      readEnv({ ...ok, [name]: value });
    } catch (e) {
      expect((e as Error).message).not.toContain(value);
    }
  });
});
