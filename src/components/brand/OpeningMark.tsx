import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { useMotionAllowed } from '@/lib/motion';
import { circle, motion, useTheme } from '@/theme';

import { SplitCircle } from './SplitCircle';

/**
 * Apertura «de construcción»: aparecen las guías finas (contorno, eje y la línea del corte al
 * 50 %), las mitades llegan desde lejos y encajan sobre ellas, y las guías se retiran. Dice sin
 * palabras que el reparto está medido. Una vez por visita, menos de 1,2 s. Sin movimiento: logo quieto.
 */
export function OpeningMark({ size = 72, label }: { size?: number; label?: string }) {
  const ok = useMotionAllowed();
  const { colors } = useTheme();
  const [joined, setJoined] = useState(!ok);
  const guides = useSharedValue(0);

  useEffect(() => {
    if (!ok) return;
    guides.set(
      withSequence(
        withTiming(1, { duration: motion.fast }),
        withDelay(motion.climax - motion.fast, withTiming(0, { duration: motion.base })),
      ),
    );
    const id = setTimeout(() => setJoined(true), motion.fast + 60);
    return () => clearTimeout(id);
  }, [ok, guides]);

  const guideStyle = useAnimatedStyle(() => ({ opacity: guides.value }));
  const pad = size * (circle.gap / 2 + circle.apart);
  const ext = size * 0.35;
  const line = { backgroundColor: colors.textMuted, position: 'absolute' as const };

  return (
    <View style={{ width: size, height: size + 2 * pad }}>
      {ok ? (
        <Animated.View
          pointerEvents="none"
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, guideStyle]}>
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: pad,
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: StyleSheet.hairlineWidth * 2,
              borderColor: colors.textMuted,
            }}
          />
          <View
            style={[
              line,
              { left: -ext, width: size + 2 * ext, top: pad + size / 2, height: StyleSheet.hairlineWidth * 2 },
            ]}
          />
          <View
            style={[
              line,
              { top: pad - ext / 2, height: size + ext, left: size / 2, width: StyleSheet.hairlineWidth * 2 },
            ]}
          />
          <Text
            variant="caption"
            tone="muted"
            style={{ position: 'absolute', left: size + ext * 0.2, top: pad + size / 2 - 18 }}>
            {'50\u00a0%'}
          </Text>
        </Animated.View>
      ) : null}
      <SplitCircle
        size={size}
        apart={joined ? 0 : 1}
        shift={joined ? 0 : 1}
        fold={joined ? 0 : 1}
        settle={joined}
        label={label}
      />
    </View>
  );
}
