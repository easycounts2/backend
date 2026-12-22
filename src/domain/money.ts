/**
 * Dinero en EasyCounts.
 *
 * Regla de oro: todos los importes se guardan y se calculan en CÉNTIMOS ENTEROS.
 * Nunca se usan decimales de coma flotante para dinero (0,1 + 0,2 ≠ 0,3).
 * Solo se convierte a texto al mostrarlo en pantalla.
 */

/** Importe en céntimos enteros. Puede ser negativo (deuda). */
export type Cents = number;

/** Código de divisa ISO 4217 (EUR, USD, GBP…). */
export type CurrencyCode = string;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

export function assertCents(value: number, label = 'importe'): asserts value is Cents {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`El ${label} debe ser un número entero de céntimos (recibido: ${value}).`);
  }
}

/** Formatos admitidos. El inglés es el británico: comparte con el español el orden día/mes/año. */
export type MoneyLocale = 'es-ES' | 'en-GB';

let currentLocale: MoneyLocale = 'es-ES';

/** Lo fija src/i18n al arrancar, según el idioma. El dominio no sabe de idiomas. */
export function setMoneyLocale(locale: MoneyLocale): void {
  currentLocale = locale;
}

const decimalOf = (locale: MoneyLocale) => (locale === 'en-GB' ? '.' : ',');

/** Un número ya en texto con punto ("1.0842") con el decimal de quien lo lee. */
export function localizeDecimal(text: string, locale: MoneyLocale = currentLocale): string {
  return text.replace('.', decimalOf(locale));
}

/** Céntimos como se escriben en un campo: "1234,50" o "1234.50". Sin símbolo ni miles. */
export function centsToInput(cents: Cents, locale: MoneyLocale = currentLocale): string {
  assertCents(cents);
  return localizeDecimal((cents / 100).toFixed(2), locale);
}

/**
 * Convierte lo que escribe una persona ("12,50", "12.5", "1.234,56 €") a céntimos.
 * Devuelve null si el texto no es un importe válido.
 *
 * Tres cifras tras un único separador: en español «1.234» son mil doscientos y «12,345» se rechaza;
 * en inglés es al revés. Nunca se adivina.
 */
export function parseAmount(input: string, locale: MoneyLocale = currentLocale): Cents | null {
  const cleaned = input.replace(/[\s€$£]/g, '').trim();
  if (cleaned === '' || !/^-?[\d.,]+$/.test(cleaned)) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  const decimalSep = lastComma > lastDot ? ',' : '.';
  const decimalIndex = Math.max(lastComma, lastDot);

  let integerPart = cleaned;
  let decimalPart = '';
  if (decimalIndex !== -1 && cleaned.length - decimalIndex - 1 <= 2) {
    integerPart = cleaned.slice(0, decimalIndex);
    decimalPart = cleaned.slice(decimalIndex + 1);
  } else if (decimalIndex !== -1 && decimalSep === decimalOf(locale)) {
    return null; // "12,345" (o "12.345" en inglés) es ambiguo: rechazamos
  }

  const negative = integerPart.startsWith('-');
  const unsigned = negative ? integerPart.slice(1) : integerPart;
  // Separador de miles válido: grupos de 3 con un único separador ("1.234.567" o "1,234,567").
  const thousandsOk =
    unsigned === '' ||
    /^\d+$/.test(unsigned) ||
    /^\d{1,3}(\.\d{3})+$/.test(unsigned) ||
    /^\d{1,3}(,\d{3})+$/.test(unsigned);
  if (!thousandsOk) return null;
  if (decimalPart !== '' && unsigned.includes(decimalSep)) return null;
  const digits = unsigned.replace(/[.,]/g, '');
  if (digits === '' && decimalPart === '') return null;
  if (!/^\d*$/.test(digits) || !/^\d{0,2}$/.test(decimalPart)) return null;

  const cents = Number(digits || '0') * 100 + Number(decimalPart.padEnd(2, '0') || '0');
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

/** Formatea céntimos: "1.234,50 €" en español, "€1,234.50" en inglés. */
export function formatCents(cents: Cents, currency: CurrencyCode = 'EUR', locale: string = currentLocale): string {
  assertCents(cents);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    // En español, Intl no pone el punto en los miles de cuatro cifras («1234,50 €»); la guía de marca sí.
    useGrouping: 'always',
  }).format(cents / 100);
}

/**
 * Convierte un importe de otra divisa a la divisa del grupo.
 * `rate` = unidades de la divisa del grupo por 1 unidad de la divisa original.
 * Redondeo al céntimo más cercano (mitad hacia arriba en valor absoluto).
 */
export function convertCents(cents: Cents, rate: number): Cents {
  assertCents(cents);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new MoneyError(`El tipo de cambio debe ser positivo (recibido: ${rate}).`);
  }
  const raw = cents * rate;
  return Math.sign(raw) * Math.round(Math.abs(raw));
}

export function sumCents(values: readonly Cents[]): Cents {
  return values.reduce((acc, v) => {
    assertCents(v);
    return acc + v;
  }, 0);
}
