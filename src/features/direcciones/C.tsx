import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button, Text } from '@/components/ui';
import { formatCents } from '@/domain';
import { brand, fonts, useTheme } from '@/theme';

import type { Datos } from './datos';

/** C · Calma premium: una cifra, una frase y un punto melocotón. Nada más. */
export function CalmaC({ d }: { d: Datos }) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const wide = width >= 900;
  const size = wide ? 168 : 84;
  const p = d.paso;
  return (
    <View style={{ minHeight: height, padding: wide ? 64 : 28, paddingTop: 36, justifyContent: 'space-between' }}>
      <Text tone="muted">{d.nombre}</Text>
      <Animated.View entering={FadeIn.duration(420)} style={{ gap: 14 }}>
        <Text
          style={{ fontFamily: fonts.regular, fontSize: size, lineHeight: size * 1.05, letterSpacing: -size * 0.055 }}>
          {formatCents(Math.abs(d.neto), d.divisa).replace(/\s?€/, '')}
        </Text>
        <Text variant="heading" style={{ fontFamily: fonts.regular, color: colors.textMuted }}>
          {d.neto >= 0 ? 'euros a tu favor' : 'euros por poner'}
        </Text>
      </Animated.View>
      <View style={{ gap: 28, maxWidth: 420 }}>
        <View style={s.fila}>
          <View style={s.punto} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">
              {p.kind === 'decide' ? p.expense.description : p.kind === 'settle' ? 'Queda un pago' : 'Todo en orden'}
            </Text>
            <Text variant="caption" tone="muted">
              {p.kind === 'decide' ? 'Espera tu visto bueno' : 'Liquidar cuando quieras'}
            </Text>
          </View>
          {p.kind === 'decide' ? <Text variant="amount">{formatCents(p.expense.amount_cents, d.divisa)}</Text> : null}
        </View>
        <Button label="Añadir gasto" variant="secondary" />
        <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>
          {d.gastos.length} gastos este mes
        </Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  punto: { width: 12, height: 12, borderRadius: 6, backgroundColor: brand.alba },
});
