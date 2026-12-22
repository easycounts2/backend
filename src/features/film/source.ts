import type { VideoSource } from 'expo-video';

export type FilmSource = VideoSource;

/** En el móvil el metraje va dentro de la app: no hay nada que descargar. */
export function preloadFilm(): void {}
export function releaseFilm(): void {}
export async function loadFilm(): Promise<FilmSource> {
  return require('../../../assets/film/pelicula.mp4') as number;
}
