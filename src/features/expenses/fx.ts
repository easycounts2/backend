import { convertCents } from '@/domain';

/**
 * Tipo de cambio fechado para gastos pagados en otra divisa.
 * La app propone el tipo de referencia del BCE de ese día (vía Frankfurter, servicio abierto que
 * publica los tipos del BCE; solo se envían las dos divisas y la fecha, nunca datos del gasto).
 * Para divisas que el BCE no publica (ARS, COP, CLP…), la persona escribe el tipo.
 */
export const ECB_CURRENCIES = new Set([
  'EUR',
  'USD',
  'JPY',
  'BGN',
  'CZK',
  'DKK',
  'GBP',
  'HUF',
  'PLN',
  'RON',
  'SEK',
  'CHF',
  'ISK',
  'NOK',
  'TRY',
  'AUD',
  'BRL',
  'CAD',
  'CNY',
  'HKD',
  'IDR',
  'ILS',
  'INR',
  'KRW',
  'MXN',
  'MYR',
  'NZD',
  'PHP',
  'SGD',
  'THB',
  'ZAR',
]);

export const hasEcbRate = (from: string, to: string) =>
  from !== to && ECB_CURRENCIES.has(from.toUpperCase()) && ECB_CURRENCIES.has(to.toUpperCase());

export function ecbRateUrl(from: string, to: string, date: string): string {
  return `https://api.frankfurter.dev/v2/rate/${from.toLowerCase()}/${to.toLowerCase()}?date=${date}&providers=ecb`;
}

export interface FxQuote {
  rate: number;
  /** Día del tipo publicado (en fin de semana o festivo, el último día hábil anterior). */
  date: string;
  source: 'ecb' | 'manual';
}

/** Pide el tipo del BCE para ese día. Devuelve null si no hay tipo o no hay conexión. */
export async function fetchEcbRate(
  from: string,
  to: string,
  date: string,
  fetcher: typeof fetch = fetch,
): Promise<FxQuote | null> {
  if (!hasEcbRate(from, to)) return null;
  try {
    const res = await fetcher(ecbRateUrl(from, to, date));
    if (!res.ok) return null;
    const body = (await res.json()) as { rate?: unknown; date?: unknown };
    const rate = Number(body.rate);
    if (!Number.isFinite(rate) || rate <= 0) return null;
    const d = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : date;
    // Nunca un tipo con fecha posterior al gasto.
    return { rate, date: d > date ? date : d, source: 'ecb' };
  } catch {
    return null;
  }
}

/** Tipo escrito por la persona: admite coma o punto, hasta 6 decimales. */
export function parseRate(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,6})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= 1_000_000 ? n : null;
}

/** Importe en la divisa del grupo; mismo redondeo que el servidor (al céntimo, mitad hacia arriba). */
export const toGroupCents = (origCents: number, rate: number) => convertCents(origCents, rate);
