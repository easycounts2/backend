import AsyncStorage from '@react-native-async-storage/async-storage';

import { createTracker } from './tracker';

export { EVENTS, sanitize, bucketDuration, type EventName, type EventProps } from './catalog';
export type { Sink, TrackedEvent, Consent } from './tracker';

/** Única instancia de la app. Las pantallas llaman a `analytics.track(...)` y nunca esperan el resultado. */
export const analytics = createTracker(AsyncStorage);

/** Para llamar sin `await` desde los manejadores: nunca lanza ni bloquea la interfaz. */
export function track(...args: Parameters<typeof analytics.track>) {
  analytics.track(...args).catch(() => undefined);
}
