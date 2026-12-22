import { useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';

import type { FilmVideoProps } from './FilmVideo';

/** En web, un <video> propio: si el navegador no deja reproducir solo, hay que enterarse. */
export function FilmVideo({ ref, source, style, onReady, onEnd, onFail }: FilmVideoProps) {
  const video = useRef<HTMLVideoElement>(null);
  useImperativeHandle(
    ref,
    () => ({
      play: () => void video.current?.play().catch((e: DOMException) => e.name !== 'AbortError' && onFail()),
      pause: () => video.current?.pause(),
      time: () => video.current?.currentTime ?? 0,
    }),
    [onFail],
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
      onLoadedData={onReady}
      onEnded={onEnd}
      onError={onFail}
      style={{ ...(StyleSheet.flatten(style) as object), objectFit: 'fill', pointerEvents: 'none' }}
    />
  );
}
