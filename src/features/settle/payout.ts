/**
 * Raíl de pago local para liquidar (Bizum o transferencia SEPA).
 * easycounts no mueve dinero: prepara el importe y el concepto, y quien cobra puede enviar
 * sus datos de cobro por el canal que quiera. Esos datos se guardan solo en su dispositivo.
 */
import { secureStorage } from '@/lib/secureStorage';

export interface PayoutDetails {
  bizumPhone: string | null;
  iban: string | null;
}

const KEY = 'easycounts.payout.v1';

/** Quita espacios y pasa a mayúsculas. */
export const normalizeIban = (s: string) => s.replace(/[\s-]/g, '').toUpperCase();

/** IBAN válido por longitud de país conocida (ES 24) o genérica (15–34) y dígito de control mod 97. */
export function isValidIban(raw: string): boolean {
  const iban = normalizeIban(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith('ES') && iban.length !== 24) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  const digits = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1;
}

/** «ES91 2100 0418 4502 0005 1332». */
export const formatIban = (raw: string) => (normalizeIban(raw).match(/.{1,4}/g) ?? []).join(' ');

/** Últimos 4 dígitos para mostrarlo sin exponerlo entero. */
export const maskIban = (raw: string) => {
  const n = normalizeIban(raw);
  return `${n.slice(0, 4)} •••• ${n.slice(-4)}`;
};

/** Móvil español (Bizum): 9 cifras que empiezan por 6 o 7, con o sin +34. Devuelve las 9 cifras o null. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/[\s.-]/g, '').replace(/^(\+34|0034)/, '');
  return /^[67]\d{8}$/.test(d) ? d : null;
}

export const formatPhone = (nine: string) => `${nine.slice(0, 3)} ${nine.slice(3, 6)} ${nine.slice(6)}`;

/** Concepto corto (Bizum admite 35 caracteres): «easycounts · Casa». */
export function paymentConcept(groupName: string): string {
  return `easycounts · ${groupName.trim()}`.slice(0, 35).trim();
}

/** Importe para pegar en la app del banco: «26,75». */
export const amountForBank = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export async function getPayout(): Promise<PayoutDetails> {
  try {
    const raw = await secureStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<PayoutDetails>) : {};
    return { bizumPhone: v.bizumPhone ?? null, iban: v.iban ?? null };
  } catch {
    return { bizumPhone: null, iban: null };
  }
}

export async function setPayout(v: PayoutDetails): Promise<void> {
  if (!v.bizumPhone && !v.iban) return secureStorage.removeItem(KEY);
  await secureStorage.setItem(KEY, JSON.stringify(v));
}
