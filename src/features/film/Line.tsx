import { StyleSheet, type StyleProp, Text, type TextProps, type TextStyle } from 'react-native';

import { fonts } from '@/theme';

/** Métricas de Onest: con su interlineado natural, la línea base cae igual en iOS, Android y web. */
const ASCENT = 0.97;
const LINE = 1.275;

interface Props extends TextProps {
  /** Escala de unidades del fotograma a puntos. */
  s: number;
  /** Posición de la línea base, en unidades del fotograma. */
  x?: number;
  y: number;
  size: number;
  color: string;
  weight?: 'semibold' | 'bold';
  track?: number;
  style?: StyleProp<TextStyle>;
}

/**
 * Una línea de rótulo de la película, colocada por su línea base. Es dibujo, no texto de interfaz:
 * no crece con la letra del sistema porque se descuadraría; el lector de pantalla lo lee aparte.
 */
export function Line({ s, x, y, size, color, weight = 'bold', track = -0.05, style, ...rest }: Props) {
  const px = size * s;
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={1}
      {...rest}
      style={[
        styles.line,
        {
          top: y * s - ASCENT * px,
          fontFamily: fonts[weight],
          fontSize: px,
          lineHeight: LINE * px,
          letterSpacing: track * px,
          color,
        },
        x === undefined ? styles.centered : { left: x * s },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', includeFontPadding: false },
  centered: { left: 0, right: 0, textAlign: 'center' },
});
