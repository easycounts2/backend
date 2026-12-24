/**
 * Abrir easycounts sin conexión. scripts/tras-exportar.mjs lo rellena y lo publica en /sw.js.
 *
 * Guarda solo la app: la portada vacía, el código y la letra de esta versión, iguales para todo el mundo. Nunca
 * datos, ni respuestas de Supabase, ni direcciones visitadas (una invitación o un enlace de mediador llevan la
 * llave dentro). Lo que se ve sin conexión sale de la copia de cada cuenta (src/lib/offlineCache.ts).
 *
 * Con red, la página se pide siempre a la red: una versión nueva se ve al recargar, como antes.
 * Para retirarlo: docs/MARCHA_ATRAS.md.
 */
const CACHE = 'easycounts-' + '__VERSION__';
const SHELL = ['__SHELL__'];

self.addEventListener('install', (event) => {
  // Se guarda todo o nada: media app no abre.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL.map((url) => new Request(url, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        // Solo versiones anteriores de esta copia: la película (src/features/film/source.web.ts) guarda la suya.
        Promise.all(
          keys.filter((k) => /^easycounts-[0-9a-f]{12}$/.test(k) && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // El enlace del mediador se comprueba siempre en el servidor: sin red no hay nada que enseñar.
    if (url.pathname.startsWith('/mediador/')) return;
    event.respondWith(
      fetch(request).catch(() => caches.match('/', { cacheName: CACHE }).then((r) => r ?? Response.error())),
    );
  } else if (SHELL.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname, { cacheName: CACHE }).then((r) => r ?? fetch(request)));
  }
});
