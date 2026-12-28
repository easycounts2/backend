import { createContext, useContext } from 'react';
import { StyleSheet, View } from 'react-native';

import { Odometer } from '@/components/ui/Odometer';
import { Text } from '@/components/ui/Text';
import { type CurrencyCode, formatCents } from '@/domain';
import { useDiscreet, VEILED } from '@/lib/discreet';
import { fonts, type MarkShape, space, useTheme } from '@/theme';

import { barsBox, innerChord } from './geometry';

/** La barra en la que se escribe. La pone el símbolo: quien rellena la cara no tiene que medir nada. */
export interface Bar {
  side: 'top' | 'bottom';
  d: number;
  shape: MarkShape;
  /** Largo dibujado, 0..1. */
  length: number;
  /** Lo que está corrida respecto a su sitio, en puntos. */
  out?: number;
  /** Tinta sobre la barra. */
  ink: string;
}
export const BarContext = createContext<Bar | null>(null);

interface Props {
  label?: string;
  /** Una palabra o un nombre… */
  word?: string;
  /** …o un importe, que rueda si cambia. */
  cents?: number;
  currency?: CurrencyCode;
  line?: string | null;
  /** Mientras se arrastra, la cifra va pegada al dedo: sin rodar. */
  still?: boolean;
}

const LABEL = 16;
/** Letra más pequeña dentro de la barra. Si no cabe así, el texto sale al lado, sobre el fondo. */
const MIN = 16;
/** Con menos alto de barra, la línea secundaria no cabe debajo de la palabra. */
const TWO_LINES = 50;

/**
 * Lo que se lee en una barra: la etiqueta por fuera (encima de la de arriba, debajo de la de
 * abajo) y el protagonista dentro. Si la barra es corta, el protagonista se escribe a su lado.
 */
export function BarFace({ label, word, cents, currency = 'EUR', line, still }: Props) {
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const at = useContext(BarContext);
  if (!at) return null;
  const { side, d, shape, length, out = 0, ink } = at;
  const box = barsBox(d, shape);
  const top = side === 'top';
  const pad = Math.max(space.md, box.h * 0.36);
  const long = length * box.width;

  const text = word ?? (hidden ? VEILED : formatCents(cents ?? 0, currency));
  const wide = text.length * (word ? 0.56 : 0.57);
  const two = Boolean(line) && box.h >= TWO_LINES;
  const inside = long - 2 * pad >= Math.min(wide * MIN, box.width - 2 * pad);
  const room = inside ? long - 2 * pad : box.width - long - space.sm;
  const max = box.h * (two ? 0.4 : word ? 0.48 : 0.56);
  const one = room / wide;
  // Un nombre largo pasa a dos líneas antes que hacerse pequeño.
  const wrap = Boolean(word) && !two && one < MIN && box.h >= 40;
  // Si ni así cabe, termina en «…»: el nombre entero está en su fila.
  const figure = Math.min(max, wrap ? Math.min(MIN, box.h * 0.32) : Math.max(one, two ? MIN : 12));
  const color = inside ? ink : colors.text;

  // La etiqueta no pisa el anillo: en símbolos pequeños se aparta de la curva.
  // Lo alto de las letras, no el de la línea: es lo que podría tocarlo.
  const edge = box.top - LABEL;
  const chord = innerChord(d, shape.stroke, edge);
  const indent = Math.max(space.xs, d / 2 - chord - box.x - out + space.xs);
  const mouth = d / 2 - (d / 2 - shape.stroke * d) * Math.sin((shape.mouth * Math.PI) / 180);
  const end = edge >= mouth ? 0 : Math.max(0, d / 2 - chord + out);

  return (
    <>
      {label ? (
        <Text
          variant="label"
          style={[
            styles.label,
            { left: indent, right: end, color: colors.text, letterSpacing: d < 220 ? 0.4 : 1.2 },
            top ? { bottom: d / 2 - box.top + space.xs } : { top: box.bottom - d / 2 + box.h + space.xs },
          ]}
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.face,
          { height: box.h, width: room, left: inside ? pad : long + space.sm },
          top ? { bottom: box.gap / 2 } : { top: box.gap / 2 },
        ]}>
        {word ? (
          <Text
            numberOfLines={wrap ? 2 : 1}
            maxFontSizeMultiplier={1.15}
            style={{
              color,
              fontFamily: fonts.semibold,
              fontSize: figure,
              lineHeight: Math.round(figure * 1.18),
              letterSpacing: figure * -0.03,
            }}>
            {word}
          </Text>
        ) : (
          <Odometer cents={cents ?? 0} currency={currency} color={color} figure size={figure} still={still} />
        )}
        {two ? (
          <Text variant="caption" maxFontSizeMultiplier={1.15} style={[styles.line, { color }]} numberOfLines={1}>
            {line}
          </Text>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  label: { position: 'absolute' },
  face: { position: 'absolute', justifyContent: 'center' },
  line: { fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
});
