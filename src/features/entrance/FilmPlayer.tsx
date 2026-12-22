import type { Ref } from 'react';

export interface FilmHandle {
  /** Arranca. false = no se puede (aún no está, falló o el sistema bloquea la reproducción). */
  play: () => Promise<boolean>;
  pause: () => void;
}
export interface FilmPlayerProps {
  ref: Ref<FilmHandle>;
  /** Dónde va la película dentro de la pantalla. */
  box: { left: number; top: number; width: number; height: number };
  onTime: (seconds: number) => void;
  onEnd: () => void;
  onFail: (seconds: number) => void;
}

/**
 * iOS y Android: todavía sin vídeo. Hace falta el módulo nativo expo-video y una compilación de EAS para
 * probarlo; hasta entonces se ve la versión dibujada, que es la misma historia. Ver docs/MOVIL.md.
 */
export const preloadFilm = (asked = false): void => undefined;
export const filmReady = () => false;
export const FilmPlayer: ((p: FilmPlayerProps) => React.ReactNode) | null = null;
