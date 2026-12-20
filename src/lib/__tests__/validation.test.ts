import { t } from '@/i18n/es';

import { normalizeEmail, validateEmail, validateName, validatePassword } from '../validation';

describe('validación de cuenta', () => {
  it('acepta emails normales y normaliza mayúsculas y espacios', () => {
    expect(validateEmail('  Ana.Lopez@Gmail.com ')).toBeNull();
    expect(normalizeEmail('  Ana@Gmail.COM ')).toBe('ana@gmail.com');
  });

  it('rechaza emails mal escritos', () => {
    for (const bad of ['', 'ana', 'ana@', 'ana@gmail', 'ana @gmail.com', '@gmail.com']) {
      expect(validateEmail(bad)).toBe(t.auth.validation.emailInvalid);
    }
  });

  it('exige 10 caracteres con letras y números', () => {
    expect(validatePassword('corta1')).toBe(t.auth.validation.passwordShort);
    expect(validatePassword('solamenteletras')).toBe(t.auth.validation.passwordWeak);
    expect(validatePassword('1234567890')).toBe(t.auth.validation.passwordWeak);
    expect(validatePassword('cuentasclaras26')).toBeNull();
  });

  it('valida el nombre', () => {
    expect(validateName('  ')).toBe(t.auth.validation.nameRequired);
    expect(validateName('a'.repeat(61))).toBe(t.auth.validation.nameTooLong);
    expect(validateName(' Lucía ')).toBeNull();
  });
});
