/**
 * Medición de producto con permiso explícito.
 *
 * - Desactivada por defecto: sin permiso, `track` no guarda nada en el dispositivo ni envía nada.
 * - Mientras no se ha preguntado, los eventos de esta sesión esperan en memoria: si la persona acepta,
 *   entran en la cola; si dice que no o cierra la app, desaparecen.
 * - Cada evento pasa por `sanitize` (catálogo cerrado, sin importes, conceptos ni datos personales).
 * - Identificador seudónimo aleatorio de instalación, sin relación con la cuenta. Se borra y se
 *   regenera al retirar el permiso.
 * - Cola local de como mucho MAX_QUEUE eventos. Se envía por lotes a un `Sink` cuando existe.
 *   Hoy no hay ninguno conectado (la tabla del servidor espera el OK de Sergio): los eventos se
 *   quedan en el dispositivo y se descartan los más antiguos.
 */
import { sanitize, type CleanProps, type EventName, type EventProps } from './catalog';

export type TrackedEvent = { name: EventName; props: CleanProps; at: string; install: string };

export interface Sink {
  send(batch: TrackedEvent[]): Promise<void>;
}

export interface KeyValue {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
  removeItem(k: string): Promise<void>;
}

export const MAX_QUEUE = 200;
/** El servidor acepta como mucho 50 por envío. */
export const BATCH = 50;
const K = {
  consent: 'easycounts.analytics.consent',
  install: 'easycounts.analytics.install',
  queue: 'easycounts.analytics.queue',
  once: (k: string) => `easycounts.analytics.once.${k}`,
  day: 'easycounts.analytics.lastOpenDay',
};

export type Consent = 'granted' | 'denied' | 'unset';

function randomId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function createTracker(store: KeyValue, now: () => Date = () => new Date()) {
  let sink: Sink | null = null;
  let consentCache: Consent | null = null;
  const timers = new Map<string, number>();
  /** Solo en memoria: lo de esta sesión antes de preguntar. */
  let waiting: Omit<TrackedEvent, 'install'>[] = [];
  const waitingOnce = new Set<string>();
  let chain: Promise<unknown> = Promise.resolve();
  /** Serializa lecturas y escrituras de la cola para no perder eventos simultáneos. */
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const p = chain.then(fn, fn);
    chain = p.catch(() => undefined);
    return p;
  };

  async function readQueue(): Promise<TrackedEvent[]> {
    try {
      const raw = await store.getItem(K.queue);
      return raw ? (JSON.parse(raw) as TrackedEvent[]) : [];
    } catch {
      return [];
    }
  }

  async function getConsent(): Promise<Consent> {
    if (consentCache) return consentCache;
    const v = await store.getItem(K.consent).catch(() => null);
    consentCache = v === 'granted' || v === 'denied' ? v : 'unset';
    return consentCache;
  }

  async function installId(): Promise<string> {
    const existing = await store.getItem(K.install).catch(() => null);
    if (existing) return existing;
    const id = randomId();
    await store.setItem(K.install, id);
    return id;
  }

  const api = {
    getConsent,

    async setConsent(granted: boolean) {
      consentCache = granted ? 'granted' : 'denied';
      await store.setItem(K.consent, consentCache);
      const held = waiting;
      const once = [...waitingOnce];
      waiting = [];
      waitingOnce.clear();
      if (granted && (held.length || once.length)) {
        for (const k of once) await store.setItem(K.once(k), '1');
        await serial(async () => {
          const install = await installId();
          const q = [...(await readQueue()), ...held.map((e) => ({ ...e, install }))];
          await store.setItem(K.queue, JSON.stringify(q.slice(-MAX_QUEUE)));
        });
      }
      if (!granted) {
        timers.clear();
        await serial(async () => {
          await store.removeItem(K.queue);
          await store.removeItem(K.install);
        });
      }
    },

    /** Guarda un evento si hay permiso. Devuelve lo que se guardó (para pruebas), o null. */
    async track<N extends EventName>(name: N, props?: EventProps<N>): Promise<TrackedEvent | null> {
      const at = now().toISOString();
      const consent = await getConsent();
      if (consent === 'denied') return null;
      const clean = sanitize(name, props as Record<string, unknown>);
      if (!clean) return null;
      if (consent === 'unset') {
        waiting = [...waiting, { name, props: clean, at }].slice(-BATCH);
        return null;
      }
      return serial(async () => {
        const ev: TrackedEvent = { name, props: clean, at, install: await installId() };
        const q = await readQueue();
        q.push(ev);
        await store.setItem(K.queue, JSON.stringify(q.slice(-MAX_QUEUE)));
        return ev;
      });
    },

    /** Como `track`, pero solo la primera vez en este dispositivo para esa clave. */
    async trackOnce<N extends EventName>(key: string, name: N, props?: EventProps<N>) {
      return (await api.isFirst(key)) ? api.track(name, props) : null;
    },

    /** ¿Es la primera vez que pasa esto en este dispositivo? No guarda nada sin permiso. */
    async isFirst(key: string): Promise<boolean> {
      const consent = await getConsent();
      if (consent === 'denied') return false;
      if (consent === 'unset') {
        if (waitingOnce.has(key)) return false;
        waitingOnce.add(key);
        return true;
      }
      if (await store.getItem(K.once(key)).catch(() => null)) return false;
      await store.setItem(K.once(key), '1');
      return true;
    },

    /** Apertura de la app: como mucho una por día natural (retención sin seguimiento continuo). */
    async opened(props?: EventProps<'app_opened'>) {
      if ((await getConsent()) !== 'granted') return null;
      const day = now().toISOString().slice(0, 10);
      if ((await store.getItem(K.day).catch(() => null)) === day) return null;
      await store.setItem(K.day, day);
      return api.track('app_opened', props);
    },

    startTimer(key: string) {
      timers.set(key, now().getTime());
    },

    /** Milisegundos desde `startTimer`; undefined si no se inició. Lo consume. */
    stopTimer(key: string): number | undefined {
      const t0 = timers.get(key);
      timers.delete(key);
      return t0 === undefined ? undefined : now().getTime() - t0;
    },

    setSink(s: Sink | null) {
      sink = s;
    },

    /** Envía a `Sink` un lote de como mucho BATCH eventos. Si falla, la cola se queda para el siguiente intento. */
    async flush(): Promise<number> {
      if (!sink || (await getConsent()) !== 'granted') return 0;
      const s = sink;
      return serial(async () => {
        const q = await readQueue();
        if (q.length === 0) return 0;
        const batch = q.slice(0, BATCH);
        try {
          await s.send(batch);
        } catch {
          return 0;
        }
        await store.setItem(K.queue, JSON.stringify(q.slice(batch.length)));
        return batch.length;
      });
    },

    pending: () => serial(readQueue),
  };
  return api;
}

export type Tracker = ReturnType<typeof createTracker>;
