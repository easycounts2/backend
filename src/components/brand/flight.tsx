/**
 * El símbolo no se corta al cambiar de pantalla: se despega de donde estaba, viaja por encima de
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
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { flightSpring, markShape, useTheme } from '@/theme';

import { Fill } from './Fill';
import { barLengths, barsBox } from './geometry';
import { Mark, markPose, type MarkProps } from './Mark';
import { Ring } from './Ring';

/** Un símbolo tal y como está dibujado: esquina y diámetro del anillo, reparto y barras corridas, en puntos. */
export interface Pose {
  x: number;
  y: number;
  d: number;
  fraction: number;
  shape: keyof typeof markShape;
  topOut: number;
  lowOut: number;
  /** 1 = la barra de abajo va en claro (algo espera). */
  soft: number;
  /** Color de cada barra, si no es el del logo. */
  bar?: string;
  low?: string;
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
/** Símbolos montados, con la forma que tienen ahora. */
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

/** Despega hacia otro símbolo. Sin forma (fuera de la vista, oculto o en nativo) no hay viaje. */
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

/** Viaja de un símbolo montado a otro que está por llegar: aceptar un gasto y pasar al siguiente. */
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
 * Al salir de la pantalla, el símbolo vuelve al que lo trajo, si sigue montado debajo. Va al
 * desmontar, y no con un evento de navegación, para que sirva igual con la flecha, con el botón
 * del navegador y al terminar una acción. Tiene que ir antes que la vista que mide `pose`:
 * React suelta las referencias en orden. Si solo se quita el símbolo (al escribir un motivo), el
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

/** El símbolo pequeño de una lista: sale hacia su pantalla y vuelve a su fila. */
export function RowMark({
  id,
  poseRef,
  ...mark
}: MarkProps & { id: string; poseRef: React.RefObject<(() => Pose | null) | null> }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const pose = () => {
    const at = visibleRect(box.current);
    return at && markPose(at, mark);
  };
  useEffect(() => {
    poseRef.current = pose;
  });
  const away = useLanding(id, pose);
  return (
    <View ref={box} collapsable={false} style={{ opacity: away ? 0 : 1 }}>
      <Mark {...mark} />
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
  const p = useSharedValue(0);
  const to = land ?? from;
  // Se dibuja al tamaño mayor y se encoge: así los bordes nunca se ven borrosos.
  const d = Math.max(from.d, to.d);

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

  const place = useAnimatedStyle(() => ({
    transform: [
      { translateX: from.x + (to.x - from.x) * p.get() },
      { translateY: from.y + (to.y - from.y) * p.get() },
      { scale: (from.d + (to.d - from.d) * p.get()) / d },
    ],
  }));

  return (
    <View testID="flight" style={styles.layer} aria-hidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.half, styles.origin, { width: d, height: d }, place]}>
        {/* De la marca a la interfaz cambia el grosor, no la forma: una proporción se funde en la otra. */}
        <Body from={from} to={to} d={d} p={p} shape={from.shape} fades={from.shape === to.shape ? 0 : -1} />
        {from.shape === to.shape ? null : <Body from={from} to={to} d={d} p={p} shape={to.shape} fades={1} />}
      </Animated.View>
    </View>
  );
}

function Body({
  from,
  to,
  d,
  p,
  shape,
  fades,
}: {
  from: Pose;
  to: Pose;
  d: number;
  p: SharedValue<number>;
  shape: Pose['shape'];
  /** -1 se va, 1 llega, 0 se queda. */
  fades: -1 | 0 | 1;
}) {
  const { colors } = useTheme();
  const box = barsBox(d, markShape[shape]);
  // Cada proporción lleva los colores de su extremo: al fundirse una en otra, se funde también el color.
  const tint = fades > 0 ? to : from;
  const [a, b] = [barLengths(from.fraction), barLengths(to.fraction)];
  // En proporción al diámetro: el tamaño lo pone la escala de fuera.
  const outs = [from.topOut / from.d, to.topOut / to.d, from.lowOut / from.d, to.lowOut / to.d].map((v) => v * d);

  const seen = useAnimatedStyle(() => {
    const at = Math.min(1, Math.max(0, p.get()));
    // La que se va aguanta debajo hasta el final: fundiendo las dos a la vez se vería el fondo.
    return { opacity: fades === 0 ? 1 : fades > 0 ? Math.min(1, at * 2) : at > 0.5 ? 0 : 1 };
  });
  const topMove = useAnimatedStyle(() => ({
    transform: [{ translateX: outs[0] + (outs[1] - outs[0]) * p.get() }],
  }));
  const lowMove = useAnimatedStyle(() => ({
    transform: [{ translateX: outs[2] + (outs[3] - outs[2]) * p.get() }],
  }));
  const topLong = useDerivedValue(() => a.top + (b.top - a.top) * p.get());
  const lowLong = useDerivedValue(() => a.bottom + (b.bottom - a.bottom) * p.get());
  const pale = useAnimatedStyle(() => ({ opacity: from.soft + (to.soft - from.soft) * p.get() }));

  const pill = { width: box.width, height: box.h, borderRadius: box.h / 2 };
  return (
    <Animated.View style={[styles.half, { width: d, height: d }, seen]}>
      <Ring d={d} shape={markShape[shape]} color={colors.ring} />
      <Animated.View style={[styles.bar, pill, { left: box.x, top: box.top }, topMove]}>
        <Fill width={box.width} h={box.h} long={topLong} color={tint.bar ?? colors.bar} />
      </Animated.View>
      <Animated.View style={[styles.bar, pill, { left: box.x, top: box.bottom }, lowMove]}>
        <Fill width={box.width} h={box.h} long={lowLong} color={tint.low ?? colors.bar}>
          <Animated.View style={[pill, { backgroundColor: colors.barSoft }, pale]} />
        </Fill>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, pointerEvents: 'none', overflow: 'hidden' },
  origin: { transformOrigin: 'top left' },
  half: { position: 'absolute', left: 0, top: 0 },
  bar: { position: 'absolute' },
});
