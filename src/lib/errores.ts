import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { supabase } from './supabase';

/**
 * Qué ha fallado, sin decir a quién. El mensaje del error se queda fuera a propósito: puede llevar un
 * nombre, un concepto o un importe. Con el tipo, la pantalla y la línea del código basta para buscarlo.
 */
export function describeCrash(error: Error, segments: readonly string[]) {
  const stack = typeof error?.stack === 'string' ? error.stack : '';
  // Solo líneas de la pila («…archivo.js:12:3456»): el mensaje también puede llevar números con dos puntos.
  const place = /\.(?:js|bundle)[^\s:]*:(\d+:\d+)\)?$/m.exec(stack);
  return {
    p_kind: error instanceof Error ? error.name : '?',
    // `segments` son los nombres de las rutas en el código («[id]»), no la dirección que se ve.
    p_path: '/' + segments.filter((s) => !s.startsWith('(')).join('/'),
    p_label: place?.[1] ?? '?',
    p_version: Constants.expoConfig?.version ?? '?',
    p_platform: Platform.OS,
  };
}

/** Avisa y se olvida: sin red, sin sesión o si el servidor no lo conoce, la pantalla de error sigue igual. */
export function reportCrash(error: Error, segments: readonly string[]): void {
  try {
    void Promise.resolve(supabase?.rpc('registrar_error', describeCrash(error, segments))).catch(() => undefined);
  } catch {
    // Avisar no puede ser otro fallo.
  }
}
