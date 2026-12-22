import { useEffect, useImperativeHandle, useRef } from 'react';

import { FILM } from './film';
import type { FilmPlayerProps } from './FilmPlayer';

/** Sin avanzar durante este tiempo = atascado: se sigue con la versión nativa. */
const STALL_MS = 1200;

let ready: string | null = null;
let loading: Promise<void> | null = null;

/** Ya se puede reproducir entera, sin red. */
export const filmReady = () => ready !== null;

/**
 * Descarga UN formato, entero, mientras la persona se registra. Con ahorro de datos, ninguno, salvo que la
 * persona la haya pedido desde Ajustes.
 */
export function preloadFilm(asked = false): void {
  if (loading || typeof document === 'undefined') return;
  const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!asked && (net?.saveData || net?.effectiveType?.includes('2g'))) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const probe = document.createElement('video');
  const src = probe.canPlayType('video/webm; codecs="vp9"') === 'probably' ? FILM.webm : FILM.mp4;
  loading = fetch(src)
    .then(async (r) => {
      if (!r.ok || !r.headers.get('content-type')?.startsWith('video/')) throw new Error('film');
      ready = URL.createObjectURL(await r.blob());
    })
    .catch(() => {
      loading = null; // se puede volver a intentar en la pantalla siguiente
    });
}

type Rgb = [number, number, number];
let sampler: CanvasRenderingContext2D | null = null;

/**
 * Alrededor de la película no hay barras: sigue su propio fondo. De cada fotograma se toma el color de las
 * cuatro esquinas y se queda el más limpio (sin brillos ni partículas). La película se funde con él (ver
 * `feather`), así que no se ve dónde acaba. El primer plano son dos mitades: un color por lado.
 */
function paintAround(el: HTMLElement | null, v: HTMLVideoElement) {
  sampler ??= Object.assign(document.createElement('canvas'), { width: 2, height: 2 }).getContext('2d', {
    alpha: false,
    willReadFrequently: true,
  });
  if (!el || !sampler) return;
  const [w, h, s] = [v.videoWidth, v.videoHeight, 24];
  for (const i of [0, 1]) for (const j of [0, 1]) sampler.drawImage(v, i * (w - s), j * (h - s), s, s, i, j, 1, 1);
  const px = sampler.getImageData(0, 0, 2, 2).data;
  const [tl, tr, bl, br] = [0, 4, 8, 12].map((i): Rgb => [px[i], px[i + 1], px[i + 2]]);
  const light = (c: Rgb) => c[0] + c[1] + c[2];
  const order = [tl, tr, bl, br].sort((a, b) => light(a) - light(b));
  // Fondo oscuro: la esquina más oscura. Fondo crema: una intermedia.
  const clean = light(order[1]) < 380 ? order[0] : order[1];
  const merge = Math.min(1, Math.max(0, (v.currentTime - 0.1) / 0.25));
  const side = (a: Rgb, b: Rgb) => {
    const own = light(a) < light(b) ? a : b;
    return `rgb(${own.map((x, i) => Math.round((x + (clean[i] - x) * merge) / 2) * 2).join()})`;
  };
  const next = `linear-gradient(90deg, ${side(tl, bl)} 50%, ${side(tr, br)} 50%)`;
  if (el.dataset.fondo === next) return;
  el.dataset.fondo = next;
  el.style.backgroundImage = next;
}

/** Los bordes de la película que no tocan la pantalla se deshacen en el fondo. */
function feather(box: FilmPlayerProps['box']): React.CSSProperties {
  const side = box.left > 1 ? 'to right' : box.top > 1 ? 'to bottom' : null;
  if (!side) return {};
  const mask = `linear-gradient(${side}, transparent, #000 7%, #000 93%, transparent)`;
  return { maskImage: mask, WebkitMaskImage: mask };
}

const FILL: React.CSSProperties = { position: 'absolute', inset: 0 };
const LINE = 'rgba(130, 160, 148, 0.16)';

export const FilmPlayer: ((p: FilmPlayerProps) => React.ReactNode) | null = Player;

function Player({ ref, box, onTime, onEnd, onFail }: FilmPlayerProps) {
  const video = useRef<HTMLVideoElement>(null);
  const around = useRef<HTMLDivElement>(null);
  const on = useRef({ onTime, onEnd, onFail });
  const running = useRef(false);
  useEffect(() => {
    on.current = { onTime, onEnd, onFail };
  });

  useEffect(() => {
    let raf = 0;
    let last = -1;
    let since = performance.now();
    const fail = () => {
      if (!running.current) return;
      running.current = false;
      video.current?.pause();
      on.current.onFail(video.current?.currentTime ?? 0);
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const v = video.current;
      if (!v) return;
      // Se carga en cuanto la descarga termina, aunque la portada ya esté en pantalla.
      if (ready && !v.src) {
        v.src = ready;
        // Safari no decodifica nada hasta que se reproduce: se arranca y se para en el primer fotograma.
        v.play()
          .then(() => {
            if (running.current) return;
            v.pause();
            v.currentTime = 0;
          })
          .catch(() => undefined);
      }
      if (!running.current) {
        since = now;
        return;
      }
      if (v.currentTime !== last) {
        last = v.currentTime;
        since = now;
        on.current.onTime(last);
        paintAround(around.current, v);
      } else if (now - since > STALL_MS) fail();
    };
    raf = requestAnimationFrame(tick);
    const v = video.current;
    v?.addEventListener('error', fail);
    return () => {
      cancelAnimationFrame(raf);
      v?.removeEventListener('error', fail);
      running.current = false;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    async play() {
      const v = video.current;
      if (!v || v.readyState < 3) return false;
      try {
        await v.play();
        running.current = true;
        return true;
      } catch {
        return false; // p. ej. ahorro de batería en iPhone
      }
    },
    pause() {
      running.current = false;
      video.current?.pause();
    },
  }));

  // En escritorio, la retícula de la marca continúa a los lados.
  const step = window.innerWidth / 12;
  const grid: React.CSSProperties = {
    backgroundImage: ['90deg', '180deg'].map((a) => `linear-gradient(${a}, ${LINE} 1px, transparent 1px)`).join(),
    backgroundSize: `${step}px ${step}px`,
  };
  return (
    <>
      <div ref={around} style={FILL} />
      {box.left > 1 ? <div style={{ ...FILL, ...grid }} /> : null}
      <video
        ref={video}
        muted
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        preload="auto"
        aria-hidden
        tabIndex={-1}
        onEnded={() => {
          if (!running.current) return;
          running.current = false;
          on.current.onEnd();
        }}
        style={{ position: 'absolute', ...box, ...feather(box), display: 'block', pointerEvents: 'none' }}
      />
    </>
  );
}
