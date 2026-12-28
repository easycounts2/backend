import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { CurrencyCode, formatCents } from '@/domain';
import { useDiscreet, VEILED } from '@/lib/discreet';
import { useMotionAllowed } from '@/lib/motion';
import { t } from '@/i18n';
import { curves, motion, type as typeScale, type TypeVariant, useTheme } from '@/theme';

import { Text } from './Text';

/**
 * Anchura real de cada cifra en Onest SemiBold (avance / em). En cifras enormes, las tabulares
 * dejan un hueco feo tras el 1; en modo `figure` cada columna toma la anchura de su cifra.
 */
const ADVANCE = [0.662, 0.381, 0.562, 0.608, 0.635, 0.615, 0.623, 0.509, 0.624, 0.621];
type Sized = { fontSize: number; letterSpacing?: number };
/** Cifra a medida: el mismo interletraje (−4 %) que los titulares del kit. */
const sized = (size: number): Required<Sized> => ({ fontSize: size, letterSpacing: size * -0.04 });
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const ease = Easing.bezier(curves.reparto[0], curves.reparto[1], curves.reparto[2], curves.reparto[3]);

function Digit({
  value,
  index,
  lineHeight,
  color,
  variant,
  figure,
  size,
  still,
}: {
  value: number;
  index: number;
  lineHeight: number;
  color: string;
  variant: TypeVariant;
  figure: boolean;
  size?: number;
  still: boolean;
}) {
  const ok = useMotionAllowed() && !still;
  const y = useSharedValue(-value * lineHeight);
  useEffect(() => {
    const target = -value * lineHeight;
    // Las cifras de la derecha llegan antes: se lee como un contador de verdad. Máximo 420 ms.
    y.set(
      ok ? withDelay(Math.min(index, 6) * 30, withTiming(target, { duration: motion.base, easing: ease })) : target,
    );
  }, [value, lineHeight, index, ok, y]);
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const { fontSize, letterSpacing = 0 } = size ? sized(size) : (typeScale[variant] as Sized);
  const width = figure ? ADVANCE[value] * fontSize + letterSpacing : undefined;
  return (
    <View style={[styles.window, { height: lineHeight, width }]}>
      <Animated.View style={roll}>
        {DIGITS.map((d) => (
          <Text
            key={d}
            variant={variant}
            style={{
              color,
              ...(size ? { fontSize, letterSpacing } : null),
              lineHeight,
              height: lineHeight,
              fontVariant: figure ? ['proportional-nums'] : ['tabular-nums'],
            }}
            maxFontSizeMultiplier={figure ? 1 : undefined}>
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
  color: ink,
  figure = false,
  size,
  still = false,
}: {
  /** Texto ya formateado (p. ej. «42 %»). Si se da, se ignora `cents`. */
  text?: string;
  cents: number;
  currency?: CurrencyCode;
  variant?: TypeVariant;
  signed?: boolean;
  /** Color fijo, para importes sobre un campo de color. */
  color?: string;
  /** Cifra protagonista: columnas con la anchura de cada cifra. Ya es enorme, así que no escala. */
  figure?: boolean;
  /** Tamaño de letra a medida (cifras dentro de una barra). Manda sobre `variant`; usar con `figure`. */
  size?: number;
  /** Cambia sin rodar: cuando la cifra sigue al dedo. */
  still?: boolean;
}) {
  const { colors } = useTheme();
  const prefix = signed && cents > 0 ? '+' : '';
  const label = text ?? `${prefix}${formatCents(cents, currency)}`;
  const lineHeight = size ? Math.round(size * 1.08) : typeScale[variant].lineHeight;
  const color =
    ink ?? (text !== undefined || !signed || cents === 0 ? colors.text : cents > 0 ? colors.positive : colors.negative);
  const chars = label.split('');
  const { hidden } = useDiscreet();
  if (hidden)
    return (
      <Text
        variant={variant}
        tone="muted"
        style={[ink ? { color: ink } : null, size ? { ...sized(size), lineHeight } : null]}
        maxFontSizeMultiplier={figure ? 1 : undefined}
        accessibilityLabel={t.design.hiddenAmount}>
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
            figure={figure}
            size={size}
            still={still}
          />
        ) : (
          <Text
            key={`s${fromRight}`}
            variant={variant}
            style={{ color, ...(size ? sized(size) : null), lineHeight }}
            maxFontSizeMultiplier={figure ? 1 : undefined}
            aria-hidden>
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
