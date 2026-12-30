import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSharedValue, withSpring } from 'react-native-reanimated';

import { barsBox, Fill, Ring } from '@/components/brand';
import { useMotionAllowed } from '@/lib/motion';
import { flightSpring, markShape, useTheme } from '@/theme';

/** Largo (0..1) y color de cada barra. */
export function cardBars(
  put: number,
  due: number,
  colors: { bar: string; balanceTop: string; balanceLow: string; owe: string },
) {
  if (put === due) return { top: { long: 1, color: colors.bar }, bottom: { long: 1, color: colors.bar } };
  const most = Math.max(put, due);
  return {
    top: { long: put / most, color: colors.balanceLow },
    bottom: { long: due / most, color: put > due ? colors.balanceTop : colors.owe },
  };
}

/**
 * La «C» de cada grupo con sus cuentas de verdad: arriba lo que has puesto y abajo lo que te toca, en proporción.
 * Por eso no hay dos iguales, y a cero son el «=» del logo. Dos azules pastel si te deben; azul y amarillo
 * pastel si debes, y además la de abajo es la larga: el color nunca va solo.
 */
export function CardMark({
  d,
  width,
  put,
  due,
}: {
  /** Diámetro del anillo. */
  d: number;
  width: number;
  put: number;
  due: number;
}) {
  const { colors } = useTheme();
  const { x, top, bottom, h } = barsBox(d, markShape.living);
  const { top: upper, bottom: lower } = cardBars(put, due, colors);
  const bars = { x, h, width: width - x };
  return (
    <View style={{ width, height: d }}>
      <Ring d={d} shape={markShape.living} color={colors.ring} />
      <Bar {...bars} at={top} {...upper} />
      <Bar {...bars} at={bottom} {...lower} />
    </View>
  );
}

function Bar(p: { x: number; at: number; h: number; width: number; long: number; color: string }) {
  const ok = useMotionAllowed();
  // Parte de la medida actual: la barra solo se mueve cuando cambia tu cuenta, no al abrir la lista.
  const drawn = useSharedValue(p.long);
  useEffect(() => {
    drawn.set(ok ? withSpring(p.long, flightSpring) : p.long);
  }, [ok, p.long, drawn]);
  return (
    <View style={[styles.bar, { left: p.x, top: p.at, width: p.width, height: p.h }]}>
      <Fill width={p.width} h={p.h} long={drawn} color={p.color} />
    </View>
  );
}

const styles = StyleSheet.create({ bar: { position: 'absolute' } });
