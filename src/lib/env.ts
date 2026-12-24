/**
 * Variables de entorno públicas (EXPO_PUBLIC_*). Se incrustan en la app,
 * así que aquí NUNCA puede ir un secreto: solo la URL y la clave pública de Supabase.
 * Las claves de servicio y del agregador bancario viven solo en el servidor (Edge Functions).
 *
 * Se comprueban a mano: una librería de esquemas para seis variables era la octava parte de lo que descarga la web.
 */
type Raw = Partial<Record<string, string>>;

const url = (v: string) => /^https?:\/\/[^\s/]+\S*$/.test(v);
const email = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const atLeast = (n: number) => (v: string) => v.length >= n;
const APP_ENVS = ['development', 'preview', 'production'] as const;
type AppEnv = (typeof APP_ENVS)[number];
const appEnv = (v: string): v is AppEnv => (APP_ENVS as readonly string[]).includes(v);

export function readEnv(raw: Raw) {
  const wrong: string[] = [];
  const read = (name: string, valid: (v: string) => boolean) => {
    const value = raw[name] || undefined;
    if (value !== undefined && !valid(value)) wrong.push(name);
    return value;
  };
  const env = {
    EXPO_PUBLIC_SUPABASE_URL: read('EXPO_PUBLIC_SUPABASE_URL', url),
    EXPO_PUBLIC_SUPABASE_ANON_KEY: read('EXPO_PUBLIC_SUPABASE_ANON_KEY', atLeast(20)),
    EXPO_PUBLIC_APP_ENV: (read('EXPO_PUBLIC_APP_ENV', appEnv) ?? 'development') as AppEnv,
    /** Web pública: los enlaces de invitación apuntan aquí para que funcionen aunque no tengas la app. */
    EXPO_PUBLIC_WEB_URL: read('EXPO_PUBLIC_WEB_URL', url) ?? 'https://easycounts-web.vercel.app',
    /** Clave pública de Cloudflare Turnstile. Sin ella no se pide CAPTCHA (y en Supabase debe estar apagado). */
    EXPO_PUBLIC_TURNSTILE_SITE_KEY: read('EXPO_PUBLIC_TURNSTILE_SITE_KEY', atLeast(10)),
    /** Correo de atención que se enseña en Ayuda. Sin él, la app dice que aún no hay. */
    EXPO_PUBLIC_CONTACT_EMAIL: read('EXPO_PUBLIC_CONTACT_EMAIL', email),
  };
  if (wrong.length) throw new Error(`Configuración no válida en .env: ${wrong.join(', ')}`);
  return env;
}

// Cada variable se nombra entera: Expo la sustituye por su valor al compilar.
export const env = readEnv({
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
  EXPO_PUBLIC_WEB_URL: process.env.EXPO_PUBLIC_WEB_URL,
  EXPO_PUBLIC_TURNSTILE_SITE_KEY: process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY,
  EXPO_PUBLIC_CONTACT_EMAIL: process.env.EXPO_PUBLIC_CONTACT_EMAIL,
});

/** Sin Supabase configurado la app arranca igualmente, en modo local, para poder diseñar y probar. */
export const isBackendConfigured = Boolean(env.EXPO_PUBLIC_SUPABASE_URL && env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
