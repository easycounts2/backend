import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSharedValue, withSpring } from 'react-native-reanimated';

import { barsBox, Fill, innerChord, Ring } from '@/components/brand';
import { Text } from '@/components/ui';
import { useMotionAllowed } from '@/lib/motion';
import { flightSpring, fonts, markShape, space, useTheme } from '@/theme';

const LABEL = 18;

export interface HeroBar {
  label: string;
  /** Ya escrito: con los importes ocultos, llega tapado. */
  amount: string;
  /** Largo, 0..1, frente a la otra. */
  long: number;
  color: string;
}

/**
 * La «C» del logo con tu cuenta dentro. Arriba lo que has puesto y abajo lo que te toca; lo que una sobresale de la
 * otra es tu saldo. Las barras salen por la boca del anillo hasta el borde del panel. Al saldar miden lo mismo: «=».
 */
export function HeroMark({ top, bottom, width, ring }: { top: HeroBar; bottom: HeroBar; width: number; ring: string }) {
  const d = useWindowDimensions().height < 700 ? 148 : 172;
  const box = barsBox(d, markShape.living);
  return (
    <View style={{ width, height: d }} aria-hidden importantForAccessibility="no-hide-descendants">
      <Ring d={d} shape={markShape.living} color={ring} />
      <Bar {...top} d={d} at={box.top} width={width - box.x} />
      <Bar {...bottom} d={d} at={box.bottom} width={width - box.x} low />
    </View>
  );
}

function Bar({
  label,
  amount,
  long,
  color,
  d,
  at,
  width,
  low,
}: HeroBar & { d: number; at: number; width: number; low?: boolean }) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const { x, h } = barsBox(d, markShape.living);
  const drawn = useSharedValue(ok ? 0 : long);
  useEffect(() => {
    drawn.set(ok ? withSpring(long, flightSpring) : long);
  }, [ok, long, drawn]);
  const size = Math.round(h * 0.54);
  const inside = long * width >= amount.length * size * 0.58 + 2 * space.lg;
  // La etiqueta esquiva la curva del anillo.
  const edge = low ? at + h + LABEL : at - LABEL;
  const indent = Math.max(space.xs, d / 2 - innerChord(d, markShape.living.stroke, edge) - x + space.sm);
  return (
    <View style={[styles.bar, { left: x, top: at, width, height: h }]}>
      <Fill width={width} h={h} long={drawn} color={color} />
      <Text
        variant="caption"
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
        style={[styles.label, { left: indent, color: colors.onHero }, low ? { top: h } : { bottom: h }]}>
        {label}
      </Text>
      <Text
        maxFontSizeMultiplier={1.1}
        numberOfLines={1}
        style={[
          styles.amount,
          {
            fontSize: size,
            lineHeight: h,
            left: inside ? space.lg : Math.max(long * width, h * Math.min(1, long)) + space.sm,
            color: inside ? colors.onHeroBar : colors.onHero,
          },
        ]}>
        {amount}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute' },
  label: { position: 'absolute', fontFamily: fonts.medium },
  amount: { position: 'absolute', fontFamily: fonts.semibold, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
});
