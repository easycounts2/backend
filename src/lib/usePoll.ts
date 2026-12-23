import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/** Mientras alguien mira la pantalla esperando a otra persona. */
const LIVELY = 3000;
/** Pasado un rato, con menos frecuencia: seguramente ha dejado el móvil en la mesa. */
const CALM = 10_000;
const LIVELY_FOR = 120_000;

/**
 * Pregunta al servidor cada pocos segundos mientras la pantalla está delante, para que lo que hace la
 * otra persona aparezca solo. Se calla en segundo plano y pregunta en cuanto se vuelve. Nunca lanza
 * una consulta si la anterior sigue en marcha.
 */
export function usePoll(on: boolean, ask: () => Promise<unknown>) {
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  }, [ask]);

  useFocusEffect(
    useCallback(() => {
      if (!on) return;
      const since = Date.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      let busy = false;
      let alive = true;
      const next = () => {
        clearTimeout(timer);
        if (alive) timer = setTimeout(() => void tick(), Date.now() - since < LIVELY_FOR ? LIVELY : CALM);
      };
      const tick = async () => {
        if (busy) return;
        if (AppState.currentState !== 'background') {
          busy = true;
          // Un corte de red no rompe la espera: se vuelve a preguntar.
          await latest.current().catch(() => undefined);
          busy = false;
        }
        next();
      };
      next();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') void tick();
      });
      return () => {
        alive = false;
        clearTimeout(timer);
        sub.remove();
      };
    }, [on]),
  );
}
