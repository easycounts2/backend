/**
 * Versión de los textos legales que acepta la persona. Cambiarla obliga a volver a aceptarlos
 * (la app compara con `profiles.consent_version`).
 */
export const CONSENT_VERSION = '2026-12-20';

export function needsConsent(profile: { terms_accepted_at: string | null; consent_version: string | null } | null) {
  if (!profile) return false;
  return !profile.terms_accepted_at || profile.consent_version !== CONSENT_VERSION;
}
