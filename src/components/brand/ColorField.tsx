import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useMotionAllowed } from '@/lib/motion';
import { curves, motion } from '@/theme';

const ease = Easing.bezier(curves.reparto[0], curves.reparto[1], curves.reparto[2], curves.reparto[3]);

/** Valor que se queda en el anterior hasta que el color nuevo ha llegado al texto. */
export function useSettled<T>(value: T, delay: number): T {
  const ok = useMotionAllowed();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setShown(value), ok ? delay : 0);
    return () => clearTimeout(id);
  }, [value, delay, ok]);
  return ok ? shown : value;
}

/**
 * Campo de color de marca. Al cambiar de color, el nuevo sale del círculo partido y llena la
 * superficie: el estado «se derrama» desde el símbolo. Solo transform. Con «reducir movimiento»
 * cambia de golpe. Va dentro de un contenedor con posición y `overflow: 'hidden'`.
 */
export function ColorField({ color, origin }: { color: string; origin: { right?: number; left?: number; y: number } }) {
  const ok = useMotionAllowed();
  // `base` es el color ya asentado; mientras difiere de `color`, el disco crece por encima.
  const base = useSettled(color, motion.slow);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const scale = useSharedValue(0);

  useEffect(() => {
    scale.set(0);
    if (ok) scale.set(withTiming(1, { duration: motion.slow, easing: ease }));
  }, [color, ok, scale]);

  const x = origin.left ?? size.w - (origin.right ?? 0);
  // Radio hasta la esquina más lejana: el disco siempre cubre todo el campo.
  const r = Math.ceil(Math.hypot(Math.max(x, size.w - x), Math.max(origin.y, size.h - origin.y)));
  const disc = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: base }]}>
      {base !== color && size.w > 0 ? (
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: x - r,
              top: origin.y - r,
              width: r * 2,
              height: r * 2,
              borderRadius: r,
              backgroundColor: color,
            },
            disc,
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' } });
