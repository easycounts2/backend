import { useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';

import type { FilmVideoProps } from './FilmVideo';

/** En web, un <video> propio: si el navegador no deja reproducir solo, hay que enterarse. */
export function FilmVideo({ ref, source, style, onReady, onEnd, onFail }: FilmVideoProps) {
  const video = useRef<HTMLVideoElement>(null);
  const started = useRef(false);
  const on = useRef({ onReady, onFail });
  useEffect(() => {
    on.current = { onReady, onFail };
  });

  // Ensayo durante el saludo: Safari en iPhone no decodifica nada hasta que se reproduce. Se arranca y se
  // para en el primer fotograma. Si el sistema lo impide (bajo consumo), se sabe ahora y no a mitad.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let alive = true;
    v.play()
      .then(() => {
        if (!alive || started.current) return;
        v.pause();
        v.addEventListener('seeked', () => alive && on.current.onReady(), { once: true });
        v.currentTime = 0;
      })
      .catch((e: DOMException) => {
        if (alive && e.name !== 'AbortError') on.current.onFail();
      });
    return () => {
      alive = false;
    };
  }, [source]);

  useImperativeHandle(
    ref,
    () => ({
      play: () => {
        started.current = true;
        void video.current?.play().catch((e: DOMException) => e.name !== 'AbortError' && on.current.onFail());
      },
      pause: () => video.current?.pause(),
      time: () => video.current?.currentTime ?? 0,
    }),
    [],
  );
  return (
    <video
      ref={video}
      src={source as string}
      muted
      playsInline
      preload="auto"
      disablePictureInPicture
      disableRemotePlayback
      aria-hidden
      tabIndex={-1}
      onEnded={onEnd}
      onError={onFail}
      style={{ ...(StyleSheet.flatten(style) as object), objectFit: 'fill', pointerEvents: 'none' }}
    />
  );
}
