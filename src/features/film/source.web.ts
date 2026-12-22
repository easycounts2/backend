import { Asset } from 'expo-asset';

import { lang } from '@/i18n';

export type FilmSource = string;

const FILES = {
  webm: () => require('../../../assets/film/pelicula.webm') as number,
  mp4: () => require('../../../assets/film/pelicula.mp4') as number,
  /** 480 px de ancho, solo con ahorro de datos o conexión lenta. */
  light: () => require('../../../assets/film/pelicula-ligera.mp4') as number,
};

const CACHE = 'easycounts-film';
let job: Promise<FilmSource> | null = null;

type Connection = { saveData?: boolean; effectiveType?: string };

/** Un solo archivo: el que mejor va en este navegador y con esta conexión. */
export function pickFile(): keyof typeof FILES {
  const net = (navigator as Navigator & { connection?: Connection }).connection;
  if (net?.saveData || /(^|-)[23]g$/.test(net?.effectiveType ?? '')) return 'light';
  // Safari dice que puede con VP9, pero solo el H.264 va siempre por hardware.
  const safari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
  const vp9 = document.createElement('video').canPlayType('video/webm; codecs="vp9"') === 'probably';
  return vp9 && !safari ? 'webm' : 'mp4';
}

/** Descarga entera antes de empezar: una vez arranca, no puede pararse a mitad. */
async function download(): Promise<FilmSource> {
  const url = Asset.fromModule(FILES[pickFile()]()).uri;
  // El enlace del email recarga la página: la caché conserva lo ya descargado durante el registro.
  const cache = await globalThis.caches?.open(CACHE).catch(() => null);
  let res = await cache?.match(url);
  if (!res) {
    res = await fetch(url);
    if (!res.ok || !(res.headers.get('content-type') ?? 'video/').startsWith('video/')) throw new Error('film');
    await cache?.put(url, res.clone()).catch(() => undefined);
    // Fuera las versiones anteriores: el nombre lleva la huella del archivo.
    for (const old of (await cache?.keys()) ?? [])
      if (old.url !== new URL(url, location.href).href) await cache?.delete(old);
  }
  return URL.createObjectURL(await res.blob());
}

export function loadFilm(): Promise<FilmSource> {
  job ??= download().catch((e) => {
    job = null; // para que se pueda reintentar
    throw e;
  });
  return job;
}

/** Se llama durante el registro. No descarga nada si esta persona va a ver la versión nativa. */
export function preloadFilm(): void {
  if (lang !== 'es' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  loadFilm().catch(() => undefined);
}

/** Libera la memoria al terminar; el archivo sigue en la caché para volver a verla. */
export function releaseFilm(): void {
  const done = job;
  job = null;
  done?.then((url) => URL.revokeObjectURL(url)).catch(() => undefined);
}
