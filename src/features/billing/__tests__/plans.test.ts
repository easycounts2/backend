import { daysLeft, FREE_CONFIG, hasPremium, INCLUDED_NOW, normalizeReferralCode, yearlySavingPercent } from '../plans';

const now = new Date('2027-01-10T12:00:00Z');
const on = { ...FREE_CONFIG, enabled: true };

describe('pase de grupo', () => {
  it('con el interruptor apagado todo es Premium', () => {
    expect(hasPremium(FREE_CONFIG, null, now)).toBe(true);
  });
  it('encendido, solo con pase vigente', () => {
    expect(hasPremium(on, null, now)).toBe(false);
    expect(hasPremium(on, { premium_until: '2027-01-11T00:00:00Z', source: 'trial' }, now)).toBe(true);
    expect(hasPremium(on, { premium_until: '2027-01-10T11:59:59Z', source: 'trial' }, now)).toBe(false);
  });
  it('cuenta los días que quedan hacia arriba', () => {
    expect(daysLeft({ premium_until: '2027-01-11T00:00:00Z', source: 'trial' }, now)).toBe(1);
    expect(daysLeft({ premium_until: '2027-02-09T12:00:00Z', source: 'trial' }, now)).toBe(30);
    expect(daysLeft(null, now)).toBe(0);
  });
  it('el anual de 39,99 € ahorra un 33 % frente a 12 × 4,99 €', () => {
    expect(yearlySavingPercent(FREE_CONFIG)).toBe(33);
  });
  it('no vende el banco mientras no exista', () => {
    expect(INCLUDED_NOW).not.toContain('bank');
    expect(INCLUDED_NOW).toContain('receipts');
  });
  it('normaliza códigos de invitación', () => {
    expect(normalizeReferralCode(' ab12 cd34 ')).toBe('AB12CD34');
    expect(normalizeReferralCode('a-b')).toBeNull();
  });
});
