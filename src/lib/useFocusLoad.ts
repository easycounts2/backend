import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { onRefresh } from './refresh';

/**
 * Carga al montar y cada vez que la pantalla vuelve a tener el foco.
 *
 * Solo con useFocusEffect, una pestaña que se monta justo al iniciar sesión (cambio de rutas
 * protegidas) puede no recibir el primer "foco" y quedarse cargando para siempre. Aquí el montaje
 * también carga, y las dos llamadas casi simultáneas se funden en una.
 */
export function useFocusLoad(load: () => unknown) {
  const last = useRef<{ fn: unknown; at: number }>({ fn: null, at: 0 });
  const run = useCallback(() => {
    const now = Date.now();
    if (last.current.fn === load && now - last.current.at < 800) return;
    last.current = { fn: load, at: now };
    void load();
  }, [load]);
  useEffect(() => {
    run();
  }, [run]);
  useFocusEffect(
    useCallback(() => {
      run();
      const again = () => void load();
      const stop = onRefresh(again);
      // Web: al volver la conexión, lo que se está mirando se pone al día solo. Aquí no se funden llamadas: la
      // anterior pudo hacerse sin red un instante antes.
      if (Platform.OS === 'web') window.addEventListener('online', again);
      return () => {
        stop();
        if (Platform.OS === 'web') window.removeEventListener('online', again);
      };
    }, [run, load]),
  );
}
