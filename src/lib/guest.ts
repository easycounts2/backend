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

/** Entrar como invitado (sin email ni contraseña). */
export async function signInAsGuest(captchaToken?: string): Promise<void> {
  if (!supabase) throw new Error('Sin servidor');
  const { error } = await supabase.auth.signInAnonymously({ options: { captchaToken } });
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
