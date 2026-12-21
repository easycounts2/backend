import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/lib/supabase';

import { createTracker } from './tracker';

export { EVENTS, sanitize, bucketDuration, type EventName, type EventProps } from './catalog';
export type { Sink, TrackedEvent, Consent } from './tracker';

/** Única instancia de la app. Las pantallas llaman a `track(...)` y nunca esperan el resultado. */
export const analytics = createTracker(AsyncStorage);

// Destino: la función `registrar_eventos` del servidor. Si aún no existe o no hay red, el envío
// falla, la cola se queda en el dispositivo y se reintenta en la siguiente apertura.
if (supabase) {
  const client = supabase;
  analytics.setSink({
    async send(batch) {
      const { error } = await client.rpc('registrar_eventos', { p_events: batch });
      if (error) throw error;
    },
  });
}

/** Para llamar sin `await` desde los manejadores: nunca lanza ni bloquea la interfaz. */
export function track(...args: Parameters<typeof analytics.track>) {
  analytics.track(...args).catch(() => undefined);
}
