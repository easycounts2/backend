import { CONSENT_VERSION, needsConsent, OLDEST_VALID_VERSION } from '../legal';
import { LOCK_AFTER_MS, shouldLock } from '../lockPolicy';

describe('bloqueo con Face ID / huella', () => {
  const t0 = 1_000_000;

  it('no bloquea si está desactivado', () => {
    expect(shouldLock(t0, t0 + 10 * LOCK_AFTER_MS, false)).toBe(false);
  });

  it('no bloquea si solo sales un momento (p. ej. para copiar un código)', () => {
    expect(shouldLock(t0, t0 + LOCK_AFTER_MS - 1, true)).toBe(false);
  });

  it('bloquea al volver tras 30 segundos o más', () => {
    expect(shouldLock(t0, t0 + LOCK_AFTER_MS, true)).toBe(true);
  });

  it('no bloquea si nunca pasó a segundo plano', () => {
    expect(shouldLock(null, t0, true)).toBe(false);
  });
});

describe('consentimientos', () => {
  it('pide aceptar si no hay fecha o la versión cambió', () => {
    expect(needsConsent({ terms_accepted_at: null, consent_version: null })).toBe(true);
    expect(needsConsent({ terms_accepted_at: '2026-12-20T10:00:00Z', consent_version: '2020-01-01' })).toBe(true);
    expect(needsConsent({ terms_accepted_at: '2026-12-20T10:00:00Z', consent_version: CONSENT_VERSION })).toBe(false);
    expect(needsConsent(null)).toBe(false);
    // Un texto más claro no obliga a nadie a volver a aceptar; subir OLDEST_VALID_VERSION, sí.
    expect(needsConsent({ terms_accepted_at: '2026-12-22T10:00:00Z', consent_version: OLDEST_VALID_VERSION })).toBe(
      false,
    );
    expect(
      needsConsent({
        terms_accepted_at: '2026-12-20T10:00:00Z',
        consent_version: CONSENT_VERSION,
        must_confirm_age: true,
      }),
    ).toBe(true);
  });
});
