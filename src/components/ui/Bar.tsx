import { useEffect } from 'react';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useMotionAllowed } from '@/lib/motion';
import { motion } from '@/theme';

/**
 * Relleno de una barra de progreso que se dibuja desde la izquierda al aparecer o al cambiar.
 * `ratio` en [0, 1]. Con "reducir movimiento" se pinta directamente en su sitio.
 */
export function BarFill({ ratio, color, height = 8 }: { ratio: number; color: string; height?: number }) {
  const ok = useMotionAllowed();
  const target = Math.min(1, Math.max(0, ratio));
  const v = useSharedValue(ok ? 0 : target);
  useEffect(() => {
    v.set(ok ? withTiming(target, { duration: motion.slow, easing: Easing.out(Easing.cubic) }) : target);
  }, [ok, target, v]);
  const style = useAnimatedStyle(() => ({ width: `${v.value * 100}%` }));
  return <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color }, style]} />;
}
