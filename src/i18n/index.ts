/**
 * Idioma de la app: castellano de España por defecto; inglés si el móvil o el navegador están en inglés.
 * Se decide al arrancar. Importes y fechas siguen en formato español por ahora.
 */
import { getLocales } from 'expo-localization';

import { en } from './en';
import { es } from './es';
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
  try {
    return pickLang(getLocales().map((l) => l.languageCode));
  } catch {
    return 'es';
  }
}

export const lang: Lang = process.env.NODE_ENV === 'test' ? 'es' : deviceLang();
export const t: Messages = lang === 'en' ? en : es;
