import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { useMotionAllowed } from '@/lib/motion';
import { brand, circle, climaxSpring, curves, motion, useTheme } from '@/theme';

import { chordHeight } from './geometry';

export type SplitCircleProps = {
  /** Diámetro en puntos. */
  size?: number;
  /** Parte de arriba (pino) sobre el total, 0..1. 0,5 = el logo. El área es exacta. */
  fraction?: number;
  /** 0 = mitades juntas (al día). 1 = separadas al máximo (hay algo pendiente). */
  apart?: number;
  /** 0 = alineadas. 1 = desalineadas al máximo (el grupo no cuadra). Con signo. */
  shift?: number;
  /** Color de la mitad de arriba (por defecto, la del logo en este tema). */
  top?: string;
  /** Color de la mitad de abajo (por defecto, alba). */
  bottom?: string;
  /** Al pasar a true, las mitades se unen con el muelle del clímax (liquidar). */
  settle?: boolean;
  /** 3D: 0 = planas; 1 = cada mitad girada 75° sobre la línea del corte, como una tapa abierta. */
  fold?: number;
  /**
   * Corte vertical: el círculo es la marca o un avance. Tumbado (por defecto) significa «tú arriba, los
   * demás abajo» o el estado de un grupo. Ver DISENO.md §9.
   */
  upright?: boolean;
  /** Texto para lectores de pantalla. Sin él, el círculo es decorativo. */
  label?: string;
};

/** Dónde quedan las mitades dentro de la caja de `SplitCircle` tumbado (ver `Pose` en flight.tsx). */
export function splitCircleBox(at: { x: number; y: number }, props: SplitCircleProps) {
  const { size: d = 56, fraction = 0.5, apart = 0, shift = 0 } = props;
  const half = d * (circle.gap / 2 + apart * circle.apart);
  const pad = d * (circle.gap / 2 + circle.apart);
  return { x: at.x, y: at.y + pad - half, d, fraction, gap: half * 2, side: shift * d * circle.shift * 2 };
}

const bez = (c: readonly number[]) => Easing.bezier(c[0], c[1], c[2], c[3]);

/**
 * El círculo partido de easycounts como sistema vivo. Un solo componente para el indicador
 * de reparto, el estado del grupo, el sello de aprobación, el clímax de liquidar, la carga
 * y los vacíos. Todo se anima solo con transform: cada mitad es el círculo entero dentro de
 * una ventana recortada que se desplaza (la ventana y el círculo se mueven en sentidos
 * opuestos, así el corte cambia sin redibujar). Con «reducir movimiento», salta al final.
 */
export function SplitCircle({
  size = 56,
  fraction = 0.5,
  apart = 0,
  shift = 0,
  top,
  bottom = brand.alba,
  settle = false,
  fold = 0,
  upright = false,
  label,
}: SplitCircleProps) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const d = size;
  const h = chordHeight(d, fraction);
  const gap = d * circle.gap;

  const cut = useSharedValue(h);
  const sep = useSharedValue(apart);
  const off = useSharedValue(shift);
  const flap = useSharedValue(fold);

  useEffect(() => {
    if (!ok) flap.set(0);
    else if (settle) flap.set(withSpring(0, climaxSpring));
    else flap.set(withTiming(fold, { duration: motion.base, easing: bez(curves.encaje) }));
  }, [fold, settle, ok, flap]);

  useEffect(() => {
    cut.set(ok ? withTiming(h, { duration: motion.slow, easing: bez(curves.reparto) }) : h);
  }, [h, ok, cut]);

  useEffect(() => {
    const target = settle ? 0 : apart;
    if (!ok) sep.set(target);
    else if (settle) sep.set(withSpring(target, climaxSpring));
    else sep.set(withTiming(target, { duration: motion.base, easing: bez(curves.encaje) }));
  }, [apart, settle, ok, sep]);

  useEffect(() => {
    const target = settle ? 0 : shift;
    if (!ok) off.set(target);
    else if (settle) off.set(withSpring(target, climaxSpring));
    else off.set(withTiming(target, { duration: motion.base, easing: bez(curves.reparto) }));
  }, [shift, settle, ok, off]);

  // Mitad de arriba: ventana [0, cut), desplazada hacia arriba por la línea y la separación.
  const topWindow = useAnimatedStyle(() => ({
    transform: [
      { translateY: -(d - cut.value) - gap / 2 - sep.value * d * circle.apart },
      { translateX: -off.value * d * circle.shift },
      { perspective: d * 6 },
      { translateY: cut.value / 2 },
      { rotateX: `${flap.value * 75}deg` },
      { translateY: -cut.value / 2 },
    ],
  }));
  const topInner = useAnimatedStyle(() => ({ transform: [{ translateY: d - cut.value }] }));
  // Mitad de abajo: ventana [cut, d).
  const bottomWindow = useAnimatedStyle(() => ({
    transform: [
      { translateY: cut.value + gap / 2 + sep.value * d * circle.apart },
      { translateX: off.value * d * circle.shift },
      { perspective: d * 6 },
      { translateY: -cut.value / 2 },
      { rotateX: `${-flap.value * 75}deg` },
      { translateY: cut.value / 2 },
    ],
  }));
  const bottomInner = useAnimatedStyle(() => ({ transform: [{ translateY: -cut.value }] }));

  const disc = (color: string) => ({ width: d, height: d, borderRadius: d / 2, backgroundColor: color });
  const pad = d * (circle.gap / 2 + circle.apart);

  const body = (
    <View
      style={[{ width: d, height: d + 2 * pad, paddingTop: pad }, upright && styles.upright]}
      accessible={!!label}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      aria-hidden={!label}>
      <View style={{ width: d, height: d }}>
        <Animated.View style={[styles.window, { width: d, height: d }, topWindow]}>
          <Animated.View style={[disc(top ?? colors.symbolTop), topInner]} />
        </Animated.View>
        <Animated.View style={[styles.window, { width: d, height: d }, bottomWindow]}>
          <Animated.View style={[disc(bottom), bottomInner]} />
        </Animated.View>
      </View>
    </View>
  );
  // De pie, lo que se abre es el ancho: se guarda ese sitio y no el alto.
  return upright ? <View style={{ width: d + 2 * pad, height: d, ...styles.center }}>{body}</View> : body;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  upright: { transform: [{ rotate: '-90deg' }] },
  window: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
});
