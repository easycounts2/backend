import {
  amountForBank,
  formatIban,
  formatPhone,
  isValidIban,
  maskIban,
  normalizePhone,
  paymentConcept,
} from '../payout';

jest.mock('@/lib/secureStorage', () => ({ secureStorage: {} }));

describe('IBAN', () => {
  it('valida el dígito de control', () => {
    expect(isValidIban('ES91 2100 0418 4502 0005 1332')).toBe(true);
    expect(isValidIban('es9121000418450200051332')).toBe(true);
    expect(isValidIban('ES91 2100 0418 4502 0005 1333')).toBe(false);
    expect(isValidIban('ES91 2100 0418 4502 0005 133')).toBe(false);
    expect(isValidIban('DE89 3704 0044 0532 0130 00')).toBe(true);
    expect(isValidIban('hola')).toBe(false);
  });
  it('formatea y enmascara', () => {
    expect(formatIban('es9121000418450200051332')).toBe('ES91 2100 0418 4502 0005 1332');
    expect(maskIban('ES9121000418450200051332')).toBe('ES91 •••• 1332');
  });
});

describe('Bizum', () => {
  it('acepta móviles españoles', () => {
    expect(normalizePhone('+34 612 345 678')).toBe('612345678');
    expect(normalizePhone('712-345-678')).toBe('712345678');
    expect(normalizePhone('912345678')).toBeNull();
    expect(normalizePhone('61234567')).toBeNull();
    expect(formatPhone('612345678')).toBe('612 345 678');
  });
});

it('concepto e importe para el banco', () => {
  expect(paymentConcept('Casa')).toBe('easycounts · Casa');
  expect(paymentConcept('Un nombre de grupo larguísimo de verdad').length).toBeLessThanOrEqual(35);
  expect(amountForBank(2675)).toBe('26,75');
  expect(amountForBank(8420)).toBe('84,20');
});
