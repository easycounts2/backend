/**
 * La película de la entrada, aprobada por Sergio el 22/12. Los archivos salen de
 * `scripts/pelicula/preparar.sh`, que recorta la portada (el original lleva «Hola, Sergio.» quemado y no
 * puede llegar a nadie) y quita la pista de sonido.
 */
export interface Film {
  webm: string;
  mp4: string;
  /** Ancho / alto. */
  aspect: number;
  /** El círculo del último fotograma, medido en píxeles: centro (en ancho y alto) y diámetro (en ancho). */
  end: { cx: number; cy: number; d: number };
}

export const FILM: Film = {
  webm: '/pelicula/entrada.webm',
  mp4: '/pelicula/entrada.mp4',
  aspect: 720 / 1280,
  end: { cx: 359.5 / 720, cy: 507.5 / 1280, d: 80 / 720 },
};
