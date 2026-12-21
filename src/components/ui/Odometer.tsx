import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { CurrencyCode, formatCents } from '@/domain';
import { useDiscreet, VEILED } from '@/lib/discreet';
import { useMotionAllowed } from '@/lib/motion';
import { t } from '@/i18n';
import { curves, motion, type as typeScale, type TypeVariant, useTheme } from '@/theme';

import { Text } from './Text';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const ease = Easing.bezier(curves.reparto[0], curves.reparto[1], curves.reparto[2], curves.reparto[3]);

function Digit({
  value,
  index,
  lineHeight,
  color,
  variant,
}: {
  value: number;
  index: number;
  lineHeight: number;
  color: string;
  variant: TypeVariant;
}) {
  const ok = useMotionAllowed();
  const y = useSharedValue(-value * lineHeight);
  useEffect(() => {
    const target = -value * lineHeight;
    // Las cifras de la derecha llegan antes: se lee como un contador de verdad. Máximo 420 ms.
    y.set(
      ok ? withDelay(Math.min(index, 6) * 30, withTiming(target, { duration: motion.base, easing: ease })) : target,
    );
  }, [value, lineHeight, index, ok, y]);
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={[styles.window, { height: lineHeight }]}>
      <Animated.View style={roll}>
        {DIGITS.map((d) => (
          <Text
            key={d}
            variant={variant}
            style={{ color, lineHeight, height: lineHeight, fontVariant: ['tabular-nums'] }}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

/**
 * Importe con cifras que ruedan, como un cuentakilómetros. Solo transform. El lector de pantalla
 * oye el importe final de una vez. Con «reducir movimiento», las cifras cambian sin rodar.
 * Las cifras son exactas en todo momento: nunca enseña un valor intermedio inventado.
 */
export function Odometer({
  cents,
  currency = 'EUR',
  variant = 'title',
  signed = false,
  text,
}: {
  /** Texto ya formateado (p. ej. «42 %»). Si se da, se ignora `cents`. */
  text?: string;
  cents: number;
  currency?: CurrencyCode;
  variant?: TypeVariant;
  signed?: boolean;
}) {
  const { colors } = useTheme();
  const prefix = signed && cents > 0 ? '+' : '';
  const label = text ?? `${prefix}${formatCents(cents, currency)}`;
  const lineHeight = typeScale[variant].lineHeight;
  const color =
    text !== undefined || !signed || cents === 0 ? colors.text : cents > 0 ? colors.positive : colors.negative;
  const chars = label.split('');
  const { hidden } = useDiscreet();
  if (hidden)
    return (
      <Text variant={variant} tone="muted" accessibilityLabel={t.design.hiddenAmount}>
        {VEILED}
      </Text>
    );
  return (
    <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={label}>
      {chars.map((c, i) => {
        // Clave contada desde la derecha: las unidades siguen siendo la misma columna al crecer.
        const fromRight = chars.length - 1 - i;
        return /\d/.test(c) ? (
          <Digit
            key={`d${fromRight}`}
            value={Number(c)}
            index={fromRight}
            lineHeight={lineHeight}
            color={color}
            variant={variant}
          />
        ) : (
          <Text key={`s${fromRight}`} variant={variant} style={{ color, lineHeight }} aria-hidden>
            {c}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  window: { overflow: 'hidden' },
});
