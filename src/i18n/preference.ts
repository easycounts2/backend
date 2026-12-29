/** Idioma elegido en Ajustes. Se lee al arrancar, antes de pintar nada, así que tiene que ser síncrono. */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type LangPreference = 'system' | 'es' | 'en';
const KEY = 'easycounts.idioma';

export function langPreference(): LangPreference {
  try {
    const v = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : SecureStore.getItem(KEY);
    return v === 'es' || v === 'en' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** False si este dispositivo no deja guardarlo. */
export function saveLangPreference(v: LangPreference): boolean {
  try {
    if (Platform.OS === 'web') globalThis.localStorage.setItem(KEY, v);
    else SecureStore.setItem(KEY, v);
    return langPreference() === v;
  } catch {
    return false;
  }
}
