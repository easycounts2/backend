/**
 * Validación de formularios de cuenta. Devuelve el mensaje de error listo para mostrar, o null.
 * La longitud mínima coincide con `minimum_password_length` de supabase/config.toml.
 */
import { t } from '@/i18n/es';

export const MIN_PASSWORD_LENGTH = 10;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): string | null {
  return EMAIL.test(normalizeEmail(email)) ? null : t.auth.validation.emailInvalid;
}

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return t.auth.validation.passwordShort;
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) return t.auth.validation.passwordWeak;
  return null;
}

export function validateName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return t.auth.validation.nameRequired;
  if (trimmed.length > 60) return t.auth.validation.nameTooLong;
  return null;
}
