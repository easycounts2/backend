import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { barLengths, barsBox, Fill, Ring } from '@/components/brand';
import { brand, markShape, palettes, step, useTheme } from '@/theme';

/** Lo que mueve el símbolo. Cada número es un reloj en el hilo de interfaz. */
export interface Rig {
  /** Centro y radio del anillo, en puntos. */
  pose: SharedValue<{ x: number; y: number; r: number }>;
  /** 0..1: el anillo aparece girando y las barras entran por su boca. */
  ring: SharedValue<number>;
  bars: SharedValue<number>;
  /** Reparto entre las dos barras. 0,5 = «=». */
  part: SharedValue<number>;
  /** La de abajo: cuánto se sale (0..1) y cuánto se guarda (0..1). */
  out: SharedValue<number>;
  hidden: SharedValue<number>;
  /** 0 = sobre papel, 1 = sobre noche. */
  tone: SharedValue<number>;
  /** 0 = película, 1 = posado en la pantalla de debajo. */
  fly: SharedValue<number>;
}

interface Props extends Rig {
  /** Diámetro al que se dibuja, en puntos. La escala lo lleva a su tamaño. */
  d: number;
  /** Cuánto se sale la barra de abajo en la pantalla donde se posa, en proporción al diámetro. */
  landing: number;
}

/** El símbolo de la película: el mismo de la app, con transform y opacity. */
export function FilmSymbol({ d, landing, ...rig }: Props) {
  const place = useAnimatedStyle(() => {
    const { x, y, r } = rig.pose.get();
    return { transform: [{ translateX: x - d / 2 }, { translateY: y - d / 2 }, { scale: (2 * r) / d }] };
  });
  return (
    <Animated.View style={[styles.at, { width: d, height: d }, place]}>
      <Layer d={d} landing={landing} shape="logo" {...rig} />
      <Layer d={d} landing={landing} shape="living" {...rig} />
    </Animated.View>
  );
}

/** Las proporciones del logo durante la película; al volar, se funden en las de la app. */
function Layer({ d, landing, shape, ...rig }: Props & { shape: 'logo' | 'living' }) {
  const { colors } = useTheme();
  const box = barsBox(d, markShape[shape]);
  const pill = { width: box.width, height: box.h, borderRadius: box.h / 2 };
  const [day, night] = [palettes.light, palettes.dark];
  const app = shape === 'living';

  const seen = useAnimatedStyle(() => {
    const f = rig.fly.get();
    return { opacity: app ? Math.min(1, f * 2) : f > 0.5 ? 0 : 1 };
  });
  const turn = useAnimatedStyle(() => ({
    opacity: Math.min(1, rig.ring.get() * 1.6),
    transform: [{ rotate: `${(1 - rig.ring.get()) * -130}deg` }, { scale: 0.86 + 0.14 * rig.ring.get() }],
  }));
  const light = useAnimatedStyle(() => ({ opacity: app ? 1 : rig.tone.get() }));
  const topBar = useAnimatedStyle(() => ({
    opacity: Math.min(1, rig.bars.get() * 3),
    transform: [{ translateX: (1 - rig.bars.get()) * d * 0.7 }],
  }));
  const topLong = useDerivedValue(() => barLengths(rig.part.get()).top);
  const lowBar = useAnimatedStyle(() => {
    // La de abajo entra un poco después que la de arriba.
    const b = Math.min(1, Math.max(0, rig.bars.get() * 1.35 - 0.35));
    const f = rig.fly.get();
    return {
      opacity: Math.min(1, b * 3),
      transform: [{ translateX: (1 - b) * d * 0.7 + d * (rig.out.get() * step.apart * 1.9 * (1 - f) + landing * f) }],
    };
  });
  const lowLong = useDerivedValue(() => barLengths(rig.part.get()).bottom * (1 - rig.hidden.get()));
  const pale = useAnimatedStyle(() => ({ opacity: Math.max(rig.out.get(), app && landing > 0 ? rig.fly.get() : 0) }));
  const ghost = useAnimatedStyle(() => ({ opacity: rig.hidden.get() * 0.75 }));

  const fill = (color: string) => [pill, { backgroundColor: color }];
  return (
    <Animated.View style={[StyleSheet.absoluteFill, seen]}>
      <Animated.View style={[StyleSheet.absoluteFill, turn]}>
        <Ring d={d} shape={markShape[shape]} color={app ? colors.ring : day.ring} />
        {app ? null : (
          <Animated.View style={[StyleSheet.absoluteFill, light]}>
            <Ring d={d} shape={markShape.logo} color={night.ring} />
          </Animated.View>
        )}
      </Animated.View>
      <Animated.View style={[styles.bar, pill, { left: box.x, top: box.top }, topBar]}>
        <Fill width={box.width} h={box.h} long={topLong} color={app ? colors.bar : day.bar}>
          {app ? null : <Animated.View style={[fill(night.bar), light]} />}
        </Fill>
      </Animated.View>
      <Animated.View
        style={[styles.at, styles.ghost, pill, { left: box.x, top: box.bottom, borderColor: night.ring }, ghost]}
      />
      <Animated.View style={[styles.bar, pill, { left: box.x, top: box.bottom }, lowBar]}>
        <Fill width={box.width} h={box.h} long={lowLong} color={app ? colors.bar : day.bar}>
          {app ? null : <Animated.View style={[styles.at, ...fill(night.bar), light]} />}
          <Animated.View style={[styles.at, ...fill(app ? colors.barSoft : brand.azul), pale]} />
        </Fill>
      </Animated.View>
    </Animated.View>
  );
}

/** El anillo, enorme y apenas visible, detrás de las ideas: el fondo también es la marca. */
export function Backdrop({ d, style }: { d: number; style: React.ComponentProps<typeof View>['style'] }) {
  return (
    <View style={[styles.at, { width: d, height: d }, style]}>
      <Ring d={d} shape={markShape.logo} color={palettes.dark.ring} />
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute', left: 0, top: 0 },
  bar: { position: 'absolute' },
  ghost: { borderWidth: 2, borderStyle: 'dashed' },
});
