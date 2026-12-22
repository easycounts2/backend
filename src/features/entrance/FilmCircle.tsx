import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { chordHeight } from '@/components/brand/geometry';
import { brand, film, useTheme } from '@/theme';

import { type Pose, KEPT } from './timeline';

interface Props {
  d: number;
  pose: SharedValue<Pose>;
  /** 0 = mitad y mitad; 1 = el corte de «Comparte solo lo que elijas». */
  split: SharedValue<number>;
  opacity: SharedValue<number>;
  /** 1 = ya es de la app: toma los colores del tema mientras vuela, para llegar idéntico al de destino. */
  landed: SharedValue<number>;
  /** Textos dentro de cada mitad. */
  top?: ReactNode;
  bottom?: ReactNode;
  /** Líneas de construcción, por detrás y pegadas al círculo. */
  behind?: ReactNode;
}

/**
 * El círculo de la entrada. Es UNO de principio a fin: se construye, llena la pantalla, vuelve y acaba
 * siendo el círculo de «Crear mi primer grupo». Solo transform y opacity.
 */
export function FilmCircle({ d, pose, split, opacity, landed, top, bottom, behind }: Props) {
  const { colors } = useTheme();
  const half = d / 2;
  const far = chordHeight(d, KEPT);

  const place = useAnimatedStyle(() => {
    const p = pose.get();
    return {
      opacity: opacity.get(),
      transform: [{ translateX: p.cx - half }, { translateY: p.cy - half }, { rotate: `${p.rot}deg` }, { scale: p.k }],
    };
  });
  // Cada mitad es el disco entero dentro de una ventana que se desplaza: el corte cambia sin redibujar.
  const topWindow = useAnimatedStyle(() => {
    const p = pose.get();
    const cut = half + (far - half) * split.get();
    return { transform: [{ translateX: (-p.shift * d) / 2 }, { translateY: cut - d - (p.gap * d) / 2 }] };
  });
  const topInner = useAnimatedStyle(() => ({
    transform: [{ translateY: d - (half + (far - half) * split.get()) }],
  }));
  const bottomWindow = useAnimatedStyle(() => {
    const p = pose.get();
    const cut = half + (far - half) * split.get();
    return { transform: [{ translateX: (p.shift * d) / 2 }, { translateY: cut + (p.gap * d) / 2 }] };
  });
  const bottomInner = useAnimatedStyle(() => ({
    transform: [{ translateY: -(half + (far - half) * split.get()) }],
  }));

  const tint = useAnimatedStyle(() => ({ opacity: landed.get() }));

  const box = { width: d, height: d };
  return (
    <Animated.View style={[styles.abs, box, place]}>
      {behind}
      <Animated.View style={[styles.window, box, topWindow]}>
        <Animated.View style={[box, topInner]}>
          <View style={[box, { borderRadius: half, backgroundColor: film.petroleo }]} />
          <Animated.View style={[styles.abs, box, { borderRadius: half, backgroundColor: colors.symbolTop }, tint]} />
          {top}
        </Animated.View>
      </Animated.View>
      <Animated.View style={[styles.window, box, bottomWindow]}>
        <Animated.View style={[box, bottomInner]}>
          <View style={[box, { borderRadius: half, backgroundColor: film.melocoton }]} />
          <Animated.View style={[styles.abs, box, { borderRadius: half, backgroundColor: brand.alba }, tint]} />
          {bottom}
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  window: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
});
