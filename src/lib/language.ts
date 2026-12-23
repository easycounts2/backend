import { reloadAppAsync } from 'expo';

import { type LangPreference, langPreference, saveLangPreference } from '@/i18n/preference';

/** Los textos se eligen al arrancar: cambiar de idioma vuelve a abrir la app. */
export async function changeLanguage(v: LangPreference): Promise<void> {
  if (v === langPreference() || !saveLangPreference(v)) return;
  await reloadAppAsync('idioma');
}
