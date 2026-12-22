/** Quién ve la entrada sola, y cuándo. Puro para poder probarlo. */
const NEW_ACCOUNT_MS = 7 * 24 * 3600 * 1000;

export interface EntranceUser {
  created_at?: string;
  is_anonymous?: boolean;
  user_metadata?: Record<string, unknown>;
}

/**
 * Solo cuentas nuevas y solo una vez. Quien ya usaba easycounts no la ve de repente: la tiene en
 * Perfil. Un invitado sin cuenta tampoco: viene a aceptar un gasto.
 */
export function shouldPlay(user: EntranceUser | undefined, seenHere: boolean, now = Date.now()): boolean {
  if (!user || user.is_anonymous || seenHere) return false;
  if (user.user_metadata?.entrada_vista) return false;
  const born = Date.parse(user.created_at ?? '');
  return Number.isFinite(born) && now - born < NEW_ACCOUNT_MS;
}
