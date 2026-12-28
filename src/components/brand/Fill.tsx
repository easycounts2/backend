import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { barDrawn } from './geometry';

interface Props {
  width: number;
  h: number;
  /** Largo, 0..1, en el hilo de interfaz. */
  long: SharedValue<number>;
  color: string;
  top?: number;
  /** Capas de color encima, con la misma forma. */
  children?: ReactNode;
}

/**
 * Una barra que cambia de largo sin redibujar: se desliza dentro de una ventana redondeada. Cuando
 * mide menos que su alto encoge entera, y acaba en punto: el diámetro sigue siendo el largo exacto.
 */
export function Fill({ width, h, long, color, top = 0, children }: Props) {
  const clip = useAnimatedStyle(() => ({ transform: [{ scale: barDrawn(long.get(), width, h).scale }] }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: barDrawn(long.get(), width, h).x }] }));
  const pill = { width, height: h, borderRadius: h / 2 };
  return (
    <Animated.View style={[styles.window, pill, { top }, clip]}>
      <Animated.View style={[pill, { backgroundColor: color }, slide]}>{children}</Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', left: 0, overflow: 'hidden', transformOrigin: 'left center' },
});
