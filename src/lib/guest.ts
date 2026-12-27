import { CONSENT_VERSION } from './legal';
import { supabase } from './supabase';

/**
 * Invitado sin cuenta: sesión anónima de Supabase. Solo puede unirse con un enlace, aceptar o rechazar
 * lo que le toca y borrar su acceso; el servidor rechaza todo lo demás (migración fase1_invitados).
 */
export async function isGuestSession(): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session?.user.is_anonymous);
}

/**
 * Entrar como invitado (sin email ni contraseña). Quien llama enseña antes la línea legal junto al
 * botón, y la casilla de la edad marcada: las dos cosas viajan con el alta y no hace falta otra pantalla.
 */
export async function signInAsGuest(name: string, captchaToken?: string): Promise<void> {
  if (!supabase) throw new Error('Sin servidor');
  const { error } = await supabase.auth.signInAnonymously({
    options: {
      captchaToken,
      data: {
        display_name: name.trim(),
        consent_version: CONSENT_VERSION,
        terms_accepted: true,
        adult_confirmed: true,
      },
    },
  });
  if (error) throw error;
}

/** Convertir el acceso de invitado en una cuenta con email: conserva los grupos y decisiones. */
export async function upgradeGuest(i: { name: string; email: string; password: string }): Promise<void> {
  if (!supabase) throw new Error('Sin servidor');
  const { error } = await supabase.auth.updateUser({
    email: i.email.trim(),
    password: i.password,
    data: { display_name: i.name.trim() },
  });
  if (error) throw error;
}
