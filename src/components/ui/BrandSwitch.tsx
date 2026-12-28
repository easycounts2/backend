import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { touchTarget, useTheme } from '@/theme';

const W = 52;
const H = 32;
const KNOB = 26;
const TRAVEL = W - KNOB - 6;
/** Física suave: llega con un único rebote corto, como las barras al alinearse. */
const SPRING = { damping: 15, stiffness: 260, mass: 0.6 } as const;

/**
 * Interruptor propio: el botón se desliza con física suave y vibra un «paso». Solo transform
 * (el color del carril cambia de golpe, sin animarlo). Con «reducir movimiento», salta.
 */
export function BrandSwitch({
  value,
  onValueChange,
  disabled,
  label,
}: {
  value: boolean;
  onValueChange?: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const x = useSharedValue(value ? TRAVEL : 0);
  useEffect(() => {
    const to = value ? TRAVEL : 0;
    x.set(ok ? withSpring(to, SPRING) : to);
  }, [value, ok, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      disabled={disabled}
      onPress={() => {
        haptic('paso');
        onValueChange?.(!value);
      }}
      style={styles.touch}>
      <View
        style={[
          styles.track,
          { backgroundColor: value ? colors.primary : colors.textMuted, opacity: disabled ? 0.5 : 1 },
        ]}>
        <Animated.View style={[styles.knob, { backgroundColor: colors.thumb }, knob]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // La zona que se toca es más alta que el dibujo, también en web (donde no hay hitSlop).
  touch: { minHeight: touchTarget, justifyContent: 'center' },
  track: { width: W, height: H, borderRadius: H / 2, padding: 3, justifyContent: 'center' },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2 },
});
