/**
 * El puente entre el registro y la película: el símbolo del formulario no se corta al cambiar de
 * pantalla. Se despega de donde estaba, viaja por encima de las rutas y deja a la película en su
 * primer fotograma. Vive en la raíz de la app porque entre medias se desmonta una pantalla y se
 * monta otra.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Logo } from '@/components/ui/Logo';
import { brand, curves, motion } from '@/theme';

import { SYMBOL, stage } from './timeline';

/** Dónde estaba el símbolo, en puntos de pantalla: centro y radio del anillo. */
export interface Origin {
  x: number;
  y: number;
  r: number;
}

export const TRAVEL = 480;
/** Si la película no llega a salir (sin red, enlace de invitación…), el puente se retira solo. */
const GIVE_UP = 4000;

let now: { from: Origin; at: number } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const set = (next: typeof now) => {
  now = next;
  listeners.forEach((fn) => fn());
};

export const filmBridge = {
  start(from: Origin) {
    clearTimeout(timer);
    set({ from, at: Date.now() });
    timer = setTimeout(filmBridge.clear, GIVE_UP);
  },
  /** La película toma el relevo: milisegundos que le quedan al viaje, o null si no había. */
  handoff(): number | null {
    return now ? Math.max(0, TRAVEL - (Date.now() - now.at)) : null;
  },
  clear() {
    clearTimeout(timer);
    if (now) set(null);
  },
};

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const snapshot = () => now;

export function FilmBridge() {
  const trip = useSyncExternalStore(subscribe, snapshot, snapshot);
  return trip ? <Traveller key={trip.at} from={trip.from} /> : null;
}

function Traveller({ from }: { from: Origin }) {
  const { width, height } = useWindowDimensions();
  const { s, x, y } = stage(width, height);
  const to = { x: x + SYMBOL.drawn.x * s, y: y + SYMBOL.drawn.y * s, r: SYMBOL.drawn.r * s };
  const p = useSharedValue(0);
  useEffect(() => {
    const [a, b, c, d] = curves.velo;
    p.set(withTiming(1, { duration: TRAVEL, easing: Easing.bezier(a, b, c, d) }));
  }, [p]);
  const paper = useAnimatedStyle(() => ({ opacity: Math.min(1, (p.get() * TRAVEL) / motion.fast) }));
  const place = useAnimatedStyle(() => {
    const q = p.get();
    return {
      transform: [
        { translateX: from.x + (to.x - from.x) * q - to.r },
        { translateY: from.y + (to.y - from.y) * q - to.r },
        { scale: (from.r + (to.r - from.r) * q) / to.r },
      ],
    };
  });
  return (
    <View style={StyleSheet.absoluteFill} aria-hidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, styles.paper, paper]} />
      <Animated.View style={[styles.disc, place]}>
        <Logo size={to.r * 2} ring={brand.noche} bar={brand.azul} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { backgroundColor: brand.papel },
  disc: { position: 'absolute', left: 0, top: 0 },
});
