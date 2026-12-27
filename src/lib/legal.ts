/** Versión de los textos legales que se guarda con cada aceptación. Cambia cuando cambia el texto. */
export const CONSENT_VERSION = '2026-12-27';

/**
 * La más antigua que sigue valiendo. Subirla obliga a todo el mundo a aceptar otra vez: se hará una sola vez,
 * con los textos definitivos. Son fechas AAAA-MM-DD, así que se comparan como texto.
 */
export const OLDEST_VALID_VERSION = '2026-12-21';

interface Accepted {
  terms_accepted_at: string | null;
  consent_version: string | null;
  /** Lo pone el servidor en cuentas nuevas que no han dicho su edad. Falta en copias guardadas antes. */
  must_confirm_age?: boolean;
}

export function needsConsent(profile: Accepted | null) {
  if (!profile) return false;
  if (!profile.terms_accepted_at || profile.must_confirm_age) return true;
  return (profile.consent_version ?? '') < OLDEST_VALID_VERSION;
}

/** Código con el que contesta el servidor a quien no ha dicho su edad (private.antes_de_peticion). */
export const AGE_PENDING = 'edad_sin_confirmar';
