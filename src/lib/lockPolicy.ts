/** Cuánto tiempo puede estar la app en segundo plano antes de volver a pedir Face ID / huella. */
export const LOCK_AFTER_MS = 30_000;

/** Decide si hay que bloquear al volver a primer plano. */
export function shouldLock(backgroundedAt: number | null, now: number, enabled: boolean, graceMs = LOCK_AFTER_MS) {
  if (!enabled || backgroundedAt === null) return false;
  return now - backgroundedAt >= graceMs;
}
