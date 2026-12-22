import { StyleSheet, View } from 'react-native';

import { Odometer } from '@/components/ui/Odometer';
import { Text } from '@/components/ui/Text';
import { type CurrencyCode, formatCents } from '@/domain';
import { useDiscreet, VEILED } from '@/lib/discreet';
import { brand, fonts, space, useTheme } from '@/theme';

import { chordAt } from './geometry';

interface Props {
  /** Diámetro del círculo y alto de esta parte. */
  size: number;
  height: number;
  side: 'top' | 'bottom';
  label?: string;
  /** Una palabra o un nombre… */
  word?: string;
  /** …o un importe, que rueda si cambia. */
  cents?: number;
  currency?: CurrencyCode;
  line?: string | null;
  /** Qué pasa al juntar las mitades. Solo si cabe. */
  hint?: string | null;
  /** Mientras se arrastra, la cifra va pegada al dedo: sin rodar. */
  still?: boolean;
}

/** Alto mínimo de una parte para poder leerse dentro. Por debajo, el texto va fuera del círculo. */
export const FACE_MIN = 84;

/** Con menos diámetro, la pista se saldría del círculo; queda el botón de abajo. */
const HINT_MIN = 240;

/** Lo que se lee dentro de una parte del círculo: etiqueta, protagonista y, como mucho, una línea. */
export function CircleFace({ size, height: h, side, label, word, cents, currency = 'EUR', line, hint, still }: Props) {
  const { scheme } = useTheme();
  const { hidden } = useDiscreet();
  const top = side === 'top';
  const ink = top && scheme !== 'dark' ? brand.tiza : brand.tinta;
  const soft = top ? (scheme === 'dark' ? brand.pino : brand.menta) : brand.tinta;

  // Ancho del círculo a la altura del protagonista: la letra lo aprovecha entero y no se sale.
  const at = Math.min(h * 0.5, 84);
  const room = chordAt(size, h - size / 2 - at) - space.xl;
  const text = word ?? (hidden ? VEILED : formatCents(cents ?? 0, currency));
  const max = word ? size * (top ? 0.2 : 0.112) : size * (top ? 0.25 : 0.12);
  const one = room / (text.length * (word ? 0.62 : 0.55));
  // Un nombre largo pasa a dos líneas antes que hacerse pequeño.
  const wrap = Boolean(word) && one < 24;
  const figure = Math.min(max, h * 0.42, wrap ? 24 : one);

  return (
    <View style={[styles.face, top ? { paddingBottom: size * 0.06 } : { paddingTop: size * 0.075 }, { width: room }]}>
      {label ? (
        <Text variant="label" style={{ color: soft }} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
      {word ? (
        <Text
          numberOfLines={wrap ? 2 : 1}
          maxFontSizeMultiplier={1.15}
          style={{
            color: ink,
            fontFamily: fonts.semibold,
            fontSize: figure,
            lineHeight: Math.round(figure * 1.16),
            letterSpacing: figure * -0.035,
            textAlign: 'center',
          }}>
          {word}
        </Text>
      ) : (
        <Odometer cents={cents ?? 0} currency={currency} color={ink} figure size={figure} still={still} />
      )}
      {line ? (
        <Text variant="bodyStrong" style={[styles.line, { color: ink }]} numberOfLines={1}>
          {line}
        </Text>
      ) : null}
      {hint && size >= HINT_MIN && h > size * 0.45 ? (
        <Text variant="caption" style={[styles.hint, { top: size * 0.39, color: ink }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { alignItems: 'center', gap: space.xs },
  line: { fontVariant: ['tabular-nums'], textAlign: 'center' },
  hint: { position: 'absolute' },
});
