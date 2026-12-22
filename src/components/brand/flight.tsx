/**
 * El círculo no se corta al cambiar de pantalla: se despega de donde estaba, viaja por encima de
 * las rutas y se convierte en el de la siguiente (lista → grupo → gasto o pago, y vuelta).
 *
 * Quien sale llama a `takeOff` con su forma exacta y el destino; quien llega se registra con
 * `useLanding` y se queda invisible hasta que el viajero se posa encima. Vive en la raíz porque
 * entre medias se desmonta una pantalla y se monta otra. Solo transform y opacity.
 *
 * De momento, solo en web: en iOS y Android la pila nativa ya anima la pantalla y volver con el
 * dedo es interactivo; juntar las dos cosas hay que verlo en un móvil antes de encenderlo.
 */
import { type ComponentRef, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { brand, flightSpring, useTheme } from '@/theme';

import { chordHeight } from './geometry';
import { SplitCircle, type SplitCircleProps, splitCircleBox } from './SplitCircle';

/** Un círculo tal y como está dibujado: esquina de la mitad de arriba, diámetro, corte y abertura, en puntos. */
export interface Pose {
  x: number;
  y: number;
  d: number;
  fraction: number;
  gap: number;
  side: number;
}

interface Trip {
  id: number;
  from: Pose;
  to: string;
  land: Pose | null;
  /** De vuelta: no se dibuja hasta ver el destino, porque quizá la pantalla no se ha ido. */
  back: boolean;
}

/** Lo que se espera a que aparezca el destino antes de retirarse: al entrar puede estar cargando. */
const PATIENCE = { in: 1500, back: 200 } as const;

let trip: Trip | null = null;
let count = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
/** Círculos montados, con la forma que tienen ahora. */
const mounted = new Map<string, () => Pose | null>();

const set = (next: Trip | null) => {
  trip = next;
  listeners.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const current = () => trip;
const useTrip = () => useSyncExternalStore(subscribe, current, () => null);

const finish = (id: number) => {
  if (trip?.id !== id) return;
  clearTimeout(timer);
  set(null);
};

export const isFlyingTo = (id: string | undefined) => Boolean(id) && trip?.to === id;

/** Despega hacia otro círculo. Sin forma (fuera de la vista, oculto o en nativo) no hay viaje. */
export function takeOff(from: Pose | null, to: string, patience: keyof typeof PATIENCE = 'in'): void {
  if (!from) return;
  clearTimeout(timer);
  count += 1;
  const id = count;
  set({ id, from, to, land: null, back: patience === 'back' });
  timer = setTimeout(() => {
    if (trip?.id === id && !trip.land) finish(id);
  }, PATIENCE[patience]);
}

/** Viaja de un círculo montado a otro que está por llegar: aceptar un gasto y pasar al siguiente. */
export const fly = (from: string, to: string) => takeOff(mounted.get(from)?.() ?? null, to);

/** Dónde se ve una vista, o null si no se ve: un viaje hacia fuera de la pantalla no explica nada. */
export function visibleRect(view: ComponentRef<typeof View> | null): { x: number; y: number } | null {
  if (Platform.OS !== 'web' || !view) return null;
  const r = (view as unknown as HTMLElement).getBoundingClientRect();
  const middle = r.top + r.height / 2;
  return r.width && middle > 0 && middle < window.innerHeight ? { x: r.left, y: r.top } : null;
}

/** Registra un destino. Devuelve true mientras el viajero está de camino: hasta entonces, invisible. */
export function useLanding(id: string | undefined, pose: () => Pose | null): boolean {
  const now = useTrip();
  const mine = Boolean(id) && now?.to === id;
  const waiting = mine && !now?.land;
  const read = useRef(pose);
  useEffect(() => {
    read.current = pose;
  });
  useEffect(() => {
    if (!id) return;
    const mine = () => read.current();
    mounted.set(id, mine);
    return () => {
      // Al reemplazar una pantalla por otra igual, el nuevo ya ocupa el sitio.
      if (mounted.get(id) === mine) mounted.delete(id);
    };
  }, [id]);
  useEffect(() => {
    if (!waiting) return;
    let frame = 0;
    // La pantalla puede tardar un fotograma en estar colocada, o estar aún escondida.
    const look = () => {
      const at = read.current();
      if (at && trip?.to === id) set({ ...trip!, land: at });
      else frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [waiting, id]);
  return mine;
}

/**
 * Al salir de la pantalla, el círculo vuelve al que lo trajo, si sigue montado debajo. Va al
 * desmontar, y no con un evento de navegación, para que sirva igual con la flecha, con el botón
 * del navegador y al terminar una acción. Tiene que ir antes que la vista que mide `pose`:
 * React suelta las referencias en orden. Si solo se quita el círculo (al escribir un motivo), el
 * destino sigue tapado y no hay viaje.
 */
export function FlyBack({ to, pose }: { to: string; pose: () => Pose | null }) {
  const read = useRef(pose);
  useEffect(() => {
    read.current = pose;
  });
  useLayoutEffect(
    () => () => {
      if (!trip && mounted.has(to)) takeOff(read.current(), to, 'back');
    },
    [to],
  );
  return null;
}

/** El círculo pequeño de una lista: sale hacia su pantalla y vuelve a su fila. */
export function RowCircle({
  id,
  poseRef,
  ...circle
}: SplitCircleProps & { id: string; poseRef: React.RefObject<(() => Pose | null) | null> }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const pose = () => {
    const at = visibleRect(box.current);
    return at && splitCircleBox(at, circle);
  };
  useEffect(() => {
    poseRef.current = pose;
  });
  const away = useLanding(id, pose);
  return (
    <View ref={box} collapsable={false} style={{ opacity: away ? 0 : 1 }}>
      <SplitCircle {...circle} />
    </View>
  );
}

/** Capa de vuelo, encima de todas las rutas. */
export function FlightLayer() {
  const now = useTrip();
  if (!now || (now.back && !now.land)) return null;
  // Se monta de nuevo al conocer el destino. Si cambiara de tamaño ya montado, el tamaño nuevo se
  // pintaría con la escala vieja hasta el siguiente cálculo: en un móvil lento, un fogonazo.
  return <Traveller key={`${now.id}-${now.land ? 'vuela' : 'espera'}`} trip={now} />;
}

function Traveller({ trip: { id, from, land } }: { trip: Trip }) {
  const { colors } = useTheme();
  const p = useSharedValue(0);
  const to = land ?? from;
  // Se dibuja al tamaño mayor y se encoge: así los bordes nunca se ven borrosos.
  const d = Math.max(from.d, to.d);
  const cuts = [chordHeight(d, from.fraction), chordHeight(d, to.fraction)] as const;

  useEffect(() => {
    if (!land) return;
    // Arranca cuando la pantalla nueva ya está montada: en un móvil lento, ese trabajo se come los
    // primeros fotogramas, y es mejor esperar quieto que saltar a mitad de camino.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() =>
        p.set(
          withSpring(1, flightSpring, (done) => {
            'worklet';
            if (done) scheduleOnRN(finish, id);
          }),
        ),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [land, id, p]);

  const scale = (at: number) => {
    'worklet';
    return (from.d + (to.d - from.d) * at) / d;
  };
  const place = useAnimatedStyle(() => ({
    transform: [
      { translateX: from.x + (to.x - from.x) * p.get() },
      { translateY: from.y + (to.y - from.y) * p.get() },
      { scale: scale(p.get()) },
    ],
  }));
  // `p` va como argumento: así cada estilo la tiene en su cierre y se entera cuando cambia.
  const cut = (at: number) => {
    'worklet';
    return cuts[0] + (cuts[1] - cuts[0]) * at;
  };
  const topWindow = useAnimatedStyle(() => ({
    transform: [
      { translateY: cut(p.get()) - d },
      { translateX: -(from.side + (to.side - from.side) * p.get()) / 2 / scale(p.get()) },
    ],
  }));
  const topDisc = useAnimatedStyle(() => ({ transform: [{ translateY: d - cut(p.get()) }] }));
  const lowWindow = useAnimatedStyle(() => ({
    transform: [
      { translateY: cut(p.get()) + (from.gap + (to.gap - from.gap) * p.get()) / scale(p.get()) },
      { translateX: (from.side + (to.side - from.side) * p.get()) / 2 / scale(p.get()) },
    ],
  }));
  const lowDisc = useAnimatedStyle(() => ({ transform: [{ translateY: -cut(p.get()) }] }));
  const box = { width: d, height: d };
  const disc = (backgroundColor: string) => ({ ...box, borderRadius: d / 2, backgroundColor });

  return (
    <View testID="flight" style={styles.layer} aria-hidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.half, styles.origin, box, place]}>
        <Animated.View style={[styles.half, styles.window, box, topWindow]}>
          <Animated.View style={[disc(colors.symbolTop), topDisc]} />
        </Animated.View>
        <Animated.View style={[styles.half, styles.window, box, lowWindow]}>
          <Animated.View style={[disc(brand.alba), lowDisc]} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, pointerEvents: 'none', overflow: 'hidden' },
  origin: { transformOrigin: 'top left' },
  half: { position: 'absolute', left: 0, top: 0 },
  window: { overflow: 'hidden' },
});
