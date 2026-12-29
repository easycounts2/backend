import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useMotionAllowed } from '@/lib/motion';
import { climaxSpring, curves, markShape, motion, step, useTheme } from '@/theme';

import { Fill } from './Fill';
import { barLengths, barsBox } from './geometry';
import { Ring } from './Ring';

export type MarkProps = {
  /** Diámetro del anillo, en puntos. */
  size?: number;
  /** La barra de arriba sobre el total, 0..1. 0,5 = el logo. Los largos son exactos. */
  fraction?: number;
  /** 0 = barras alineadas. 1 = la de abajo, fuera y en claro: algo espera una decisión. */
  apart?: number;
  /** 0 = alineadas. 1 = la de arriba, corrida hacia dentro: falta liquidar. */
  shift?: number;
  /** Color del anillo y de cada barra (por defecto, los del logo en este tema). */
  ring?: string;
  bar?: string;
  low?: string;
  /** Las barras llegan descolocadas y se alinean con el muelle del clímax (liquidar). */
  settle?: boolean;
  /** Texto para lectores de pantalla. Sin él, el símbolo es decorativo. */
  label?: string;
};

/** Cómo está dibujado `Mark` si su esquina está en `at` (ver `Pose` en flight.tsx). */
export function markPose(at: { x: number; y: number }, props: MarkProps) {
  const { size: d = 56, fraction = 0.5, apart = 0, shift = 0, bar, low } = props;
  return {
    ...at,
    d,
    fraction,
    shape: 'logo' as const,
    topOut: -shift * d * step.shift,
    lowOut: apart * d * step.apart,
    soft: apart > 0 && !low ? 1 : 0,
    bar,
    low,
  };
}

const bez = (c: readonly number[]) => Easing.bezier(c[0], c[1], c[2], c[3]);

/**
 * El símbolo de easycounts como sistema vivo: indicador de reparto, estado del grupo, sello de
 * aprobación, liquidación, carga y vacíos. Se anima solo con transform y opacity: cada barra se
 * desliza dentro de una ventana redondeada, así cambia de largo sin redibujar ni deformar la punta.
 * Con «reducir movimiento», salta al final.
 */
export function Mark({
  size: d = 56,
  fraction = 0.5,
  apart = 0,
  shift = 0,
  ring,
  bar,
  low,
  settle = false,
  label,
}: MarkProps) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const box = barsBox(d, markShape.logo);
  const part = useSharedValue(fraction);
  const out = useSharedValue(settle && ok ? 1 : apart);
  const off = useSharedValue(settle && ok ? 1 : shift);

  useEffect(() => {
    part.set(ok ? withTiming(fraction, { duration: motion.slow, easing: bez(curves.reparto) }) : fraction);
  }, [fraction, ok, part]);

  useEffect(() => {
    const to = settle ? 0 : apart;
    if (!ok) out.set(to);
    else if (settle) out.set(withSpring(to, climaxSpring));
    else out.set(withTiming(to, { duration: motion.base, easing: bez(curves.encaje) }));
  }, [apart, settle, ok, out]);

  useEffect(() => {
    const to = settle ? 0 : shift;
    if (!ok) off.set(to);
    else if (settle) off.set(withSpring(to, climaxSpring));
    else off.set(withTiming(to, { duration: motion.base, easing: bez(curves.reparto) }));
  }, [shift, settle, ok, off]);

  const topMove = useAnimatedStyle(() => ({ transform: [{ translateX: -off.get() * d * step.shift }] }));
  const lowMove = useAnimatedStyle(() => ({ transform: [{ translateX: out.get() * d * step.apart }] }));
  const topLong = useDerivedValue(() => barLengths(part.get()).top);
  const lowLong = useDerivedValue(() => barLengths(part.get()).bottom);
  const pale = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, out.get() * 5)) }));

  const pill = { width: box.width, height: box.h, borderRadius: box.h / 2 };
  const at = (top: number) => [styles.bar, pill, { left: box.x, top }];
  return (
    <View
      style={{ width: d, height: d }}
      accessible={!!label}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      aria-hidden={!label}>
      <Ring d={d} shape={markShape.logo} color={ring ?? colors.ring} />
      <Animated.View style={[at(box.top), topMove]}>
        <Fill width={box.width} h={box.h} long={topLong} color={bar ?? colors.bar} />
      </Animated.View>
      <Animated.View style={[at(box.bottom), lowMove]}>
        <Fill width={box.width} h={box.h} long={lowLong} color={low ?? bar ?? colors.bar}>
          {low ? null : <Animated.View style={[pill, { backgroundColor: colors.barSoft }, pale]} />}
        </Fill>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ bar: { position: 'absolute' } });
