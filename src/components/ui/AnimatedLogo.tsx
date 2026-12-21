import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useMotionAllowed } from '@/lib/motion';
import { brand, motion, useTheme } from '@/theme';

/**
 * El símbolo animado: las dos mitades se separan un poco y vuelven a juntarse.
 * Se usa al cuadrar cuentas y en los estados vacíos. Cambia `playKey` para repetir la animación.
 * Con "reducir movimiento" se queda quieto.
 */
export function AnimatedLogo({ size = 56, playKey = 0 }: { size?: number; playKey?: number | string }) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const gap = useSharedValue(0);

  useEffect(() => {
    if (!ok) return;
    const easing = Easing.out(Easing.cubic);
    gap.set(
      withSequence(
        withTiming(0, { duration: 0 }),
        withDelay(
          120,
          withSequence(
            withTiming(1, { duration: motion.base, easing }),
            withTiming(0, { duration: motion.slow, easing: Easing.inOut(Easing.cubic) }),
          ),
        ),
      ),
    );
  }, [ok, playKey, gap]);

  const shift = size * 0.09;
  const topStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -gap.value * shift }] }));
  const bottomStyle = useAnimatedStyle(() => ({ transform: [{ translateY: gap.value * shift }] }));
  const h = size * 1.08;

  return (
    <View style={{ width: size, height: h }} accessibilityRole="image" accessibilityLabel="easycounts">
      <Animated.View style={[StyleSheet.absoluteFill, topStyle]}>
        <Svg width={size} height={h} viewBox="0 0 48 52">
          <Path d="M4 24A20 20 0 0 1 44 24Z" fill={colors.primary} />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, bottomStyle]}>
        <Svg width={size} height={h} viewBox="0 0 48 52">
          <Path d="M4 28A20 20 0 0 0 44 28Z" fill={brand.alba} />
        </Svg>
      </Animated.View>
    </View>
  );
}
