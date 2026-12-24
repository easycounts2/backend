/**
 * Idioma de la app: castellano de España por defecto; inglés si el móvil o el navegador están en inglés.
 * En Perfil se puede fijar uno (`preference.ts`). Se decide al arrancar. Los importes y las fechas siguen el mismo idioma (`locale`).
 */
import { getLocales } from 'expo-localization';

import { setMoneyLocale, type MoneyLocale } from '@/domain';

import { en } from './en';
import { es } from './es';
import { langPreference } from './preference';
import type { Messages } from './types';

export type Lang = 'es' | 'en';

export function pickLang(codes: readonly (string | null | undefined)[]): Lang {
  for (const c of codes) {
    const code = c?.toLowerCase();
    if (code === 'es' || code === 'ca' || code === 'gl' || code === 'eu') return 'es';
    if (code === 'en') return 'en';
  }
  return 'es';
}

function deviceLang(): Lang {
  const chosen = langPreference();
  if (chosen !== 'system') return chosen;
  try {
    return pickLang(getLocales().map((l) => l.languageCode));
  } catch {
    return 'es';
  }
}

export const lang: Lang = process.env.NODE_ENV === 'test' ? 'es' : deviceLang();
/** Inglés británico: mismo orden día/mes/año que piden los campos de fecha. */
export const localeFor = (l: Lang): MoneyLocale => (l === 'en' ? 'en-GB' : 'es-ES');
export const locale = localeFor(lang);
setMoneyLocale(locale);

/** «42 %» en español (con espacio fijo), «42%» en inglés. */
export const percentText = (v: number | string, l: Lang = lang) => (l === 'en' ? `${v}%` : `${v}\u00a0%`);

export const t: Messages = lang === 'en' ? en : es;
