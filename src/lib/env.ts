/**
 * Variables de entorno públicas (EXPO_PUBLIC_*). Se incrustan en la app,
 * así que aquí NUNCA puede ir un secreto: solo la URL y la clave pública de Supabase.
 * Las claves de servicio y del agregador bancario viven solo en el servidor (Edge Functions).
 */
import { z } from 'zod';

const schema = z.object({
  EXPO_PUBLIC_SUPABASE_URL: z.url().optional(),
  EXPO_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20).optional(),
  EXPO_PUBLIC_APP_ENV: z.enum(['development', 'preview', 'production']).default('development'),
  /** Web pública: los enlaces de invitación apuntan aquí para que funcionen aunque no tengas la app. */
  EXPO_PUBLIC_WEB_URL: z.url().default('https://easycounts-web.vercel.app'),
  /** Clave pública de Cloudflare Turnstile. Sin ella no se pide CAPTCHA (y en Supabase debe estar apagado). */
  EXPO_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(10).optional(),
  /** Correo de atención que se enseña en Ayuda. Sin él, la app dice que aún no hay. */
  EXPO_PUBLIC_CONTACT_EMAIL: z.email().optional(),
});

const parsed = schema.safeParse({
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL || undefined,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || undefined,
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV || undefined,
  EXPO_PUBLIC_WEB_URL: process.env.EXPO_PUBLIC_WEB_URL || undefined,
  EXPO_PUBLIC_TURNSTILE_SITE_KEY: process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY || undefined,
  EXPO_PUBLIC_CONTACT_EMAIL: process.env.EXPO_PUBLIC_CONTACT_EMAIL || undefined,
});

if (!parsed.success) {
  throw new Error(`Configuración no válida en .env: ${parsed.error.message}`);
}

export const env = parsed.data;

/** Sin Supabase configurado la app arranca igualmente, en modo local, para poder diseñar y probar. */
export const isBackendConfigured = Boolean(env.EXPO_PUBLIC_SUPABASE_URL && env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
