import { env } from '@/lib/env';

/**
 * CAPTCHA (Cloudflare Turnstile) para invitados, registro, acceso y recuperar contraseña.
 * Cuando se activa en Supabase › Auth › Bot and Abuse Protection, Supabase lo exige en TODAS
 * esas llamadas: por eso solo se pide si la app tiene la clave pública EXPO_PUBLIC_TURNSTILE_SITE_KEY.
 * Activar los dos a la vez (clave en Vercel/EAS y secreto en Supabase).
 */
export const CAPTCHA_SITE_KEY = env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? null;
export const captchaEnabled = CAPTCHA_SITE_KEY !== null;

export interface CaptchaProps {
  /** Token válido, o null si caduca o falla. */
  onToken: (token: string | null) => void;
  /** Cambiarlo pide un token nuevo (los tokens son de un solo uso). */
  resetKey?: number;
}

export const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
