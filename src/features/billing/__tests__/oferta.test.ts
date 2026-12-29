import { FREE_CONFIG, offersPass, PREMIUM_FEATURES } from '../plans';

const now = new Date('2027-01-10T12:00:00Z');
const on = { ...FREE_CONFIG, enabled: true };
const until = (day: string, source: 'trial' | 'beta' | 'store' = 'trial') => ({
  premium_until: `2027-01-${day}T12:00:00Z`,
  source,
});
const piso = { kind: 'piso', expenses: [{ status: 'accepted' as const }] };

describe('cuándo se enseña el pase dentro del grupo', () => {
  it('con el cobro apagado, nunca', () => {
    expect(offersPass(FREE_CONFIG, null, piso, now)).toBe(false);
  });
  it('sin pase, solo cuando alguien ya ha aceptado un gasto', () => {
    expect(offersPass(on, null, { ...piso, expenses: [] }, now)).toBe(false);
    expect(offersPass(on, null, { ...piso, expenses: [{ status: 'pending' }] }, now)).toBe(false);
    expect(offersPass(on, null, piso, now)).toBe(true);
  });
  it('durante la prueba, solo en los últimos siete días', () => {
    expect(offersPass(on, until('30'), piso, now)).toBe(false);
    expect(offersPass(on, until('18'), piso, now)).toBe(false);
    expect(offersPass(on, until('17'), piso, now)).toBe(true);
  });
  it('a quien ya paga no se le vende lo que tiene, aunque le venza pronto', () => {
    expect(offersPass(on, until('12', 'store'), piso, now)).toBe(false);
  });
  it('entre dos casas, nunca en mitad de un desacuerdo', () => {
    const hijos = {
      kind: 'coparentalidad',
      expenses: [{ status: 'accepted' as const }, { status: 'disputed' as const }],
    };
    expect(offersPass(on, null, hijos, now)).toBe(false);
    expect(offersPass(on, null, { ...hijos, expenses: [{ status: 'accepted' }, { status: 'rejected' }] }, now)).toBe(
      false,
    );
    expect(offersPass(on, null, { ...hijos, expenses: [{ status: 'accepted' }] }, now)).toBe(true);
    expect(offersPass(on, null, { ...hijos, kind: 'piso' }, now)).toBe(true);
  });
  it('compartir el resumen no es parte del pase', () => {
    expect(PREMIUM_FEATURES).not.toContain('shareSummary');
  });
});
