import { useEffect } from 'react';
import { Platform, type ViewProps } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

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
      entering={Platform.OS === 'web' ? undefined : FadeIn.duration(motion.base)}
      exiting={FadeOut.duration(motion.fast)}
      {...props}>
      {Platform.OS === 'web' ? <Once>{props.children}</Once> : props.children}
    </Animated.View>
  );
}

/** En web, `entering` es una animación CSS que se repetía cada vez que se volvía a la pantalla. */
function Once({ children }: Pick<ViewProps, 'children'>) {
  const o = useSharedValue(0);
  useEffect(() => {
    o.set(withTiming(1, { duration: motion.base }));
  }, [o]);
  return <Animated.View style={useAnimatedStyle(() => ({ opacity: o.get() }))}>{children}</Animated.View>;
}
