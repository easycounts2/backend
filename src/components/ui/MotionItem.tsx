import type { ViewProps } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { useMotionAllowed } from '@/lib/motion';
import { motion } from '@/theme';

/**
 * Elemento de lista que entra, sale y se recoloca con suavidad (por ejemplo, un gasto que
 * desaparece de "Por decidir" al aceptarlo). Con "reducir movimiento" es una vista normal.
 */
export function MotionItem(props: ViewProps) {
  const ok = useMotionAllowed();
  if (!ok) return <Animated.View {...props} />;
  return (
    <Animated.View
      layout={LinearTransition.duration(motion.base)}
      entering={FadeIn.duration(motion.base)}
      exiting={FadeOut.duration(motion.fast)}
      {...props}
    />
  );
}
