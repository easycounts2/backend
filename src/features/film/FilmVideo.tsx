import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { type Ref, useEffect, useImperativeHandle } from 'react';
import type { ViewStyle } from 'react-native';

import type { FilmSource } from './source';

export interface FilmVideoHandle {
  play: () => void;
  pause: () => void;
  /** Segundo actual del metraje. */
  time: () => number;
}
export interface FilmVideoProps {
  ref?: Ref<FilmVideoHandle>;
  source: FilmSource;
  style: ViewStyle;
  onReady: () => void;
  onEnd: () => void;
  onFail: () => void;
}

/** El metraje, sin controles, sin sonido y sin cortar la música que ya suene en el móvil. */
export function FilmVideo({ ref, source, style, onReady, onEnd, onFail }: FilmVideoProps) {
  const player = useVideoPlayer(source, (p) => {
    p.muted = true;
    p.loop = false;
    p.audioMixingMode = 'mixWithOthers';
  });
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'readyToPlay') onReady();
    if (status === 'error') onFail();
  });
  // El archivo va dentro de la app: puede estar listo antes de que haya nadie escuchando.
  useEffect(() => {
    if (player.status === 'readyToPlay') onReady();
    if (player.status === 'error') onFail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);
  useEventListener(player, 'playToEnd', onEnd);
  useImperativeHandle(
    ref,
    () => ({ play: () => player.play(), pause: () => player.pause(), time: () => player.currentTime }),
    [player],
  );
  return (
    <VideoView
      player={player}
      style={style}
      nativeControls={false}
      contentFit="fill"
      surfaceType="textureView"
      allowsPictureInPicture={false}
      fullscreenOptions={{ enable: false }}
      accessible={false}
      pointerEvents="none"
    />
  );
}
