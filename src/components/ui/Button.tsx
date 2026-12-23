import { ActivityIndicator, Pressable, PressableProps, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { useMotionAllowed } from '@/lib/motion';
import { motion, radius, space, touchTarget, useTheme } from '@/theme';

import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';

interface Props extends Omit<PressableProps, 'children' | 'style'> {
  style?: StyleProp<ViewStyle>;
  label: string;
  variant?: Variant;
  loading?: boolean;
  icon?: React.ReactNode;
  /** Colores propios cuando el botón va sobre un campo de color (ver `fields` en tokens). */
  tint?: { bg: string; fg: string; border?: string };
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  icon,
  tint,
  style,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const scale = useSharedValue(1);
  const dim = useSharedValue(1);
  const isDisabled = Boolean(disabled || loading);
  // La opacidad animada pisa a la del estilo: el desactivado tiene que ir aquí o se ve como activo.
  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: isDisabled ? 0.5 : dim.value,
  }));
  const palette: Record<Variant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: colors.primary, fg: colors.onPrimary },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.border },
    accent: { bg: colors.accent, fg: colors.onAccent },
    ghost: { bg: 'transparent', fg: colors.primary },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  };
  const p = tint ?? palette[variant];

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPressIn={(e) => {
        // Respuesta táctil: se hunde un poco. Con "reducir movimiento" solo cambia la opacidad.
        if (ok) scale.set(withTiming(motion.pressScale, { duration: motion.fast }));
        dim.set(withTiming(0.88, { duration: motion.fast }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (ok) scale.set(withSpring(1, { damping: 18, stiffness: 320 }));
        dim.set(withTiming(1, { duration: motion.fast }));
        onPressOut?.(e);
      }}
      style={[styles.base, { backgroundColor: p.bg, borderColor: p.border ?? p.bg }, pressStyle, style]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <View style={styles.row}>
          {icon}
          <Text variant="bodyStrong" style={{ color: p.fg, textAlign: 'center' }}>
            {label}
          </Text>
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: Math.max(touchTarget ?? 44, 48),
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: space.xl,
    paddingVertical: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
