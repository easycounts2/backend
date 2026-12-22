import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { SplitCircle } from '@/components/brand';
import { Text } from '@/components/ui';
import { formatCents } from '@/domain';
import { brand, fonts, useTheme } from '@/theme';

import type { Datos } from './datos';

/** A · Editorial cálida: portada de revista. Retícula fina, titular enorme y el círculo a sangre. */
export function EditorialA({ d }: { d: Datos }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const hero = wide ? 148 : 74;
  const circulo = wide ? 520 : 330;
  const line = { height: StyleSheet.hairlineWidth, backgroundColor: colors.text };
  const entero = formatCents(Math.abs(d.neto), d.divisa).split(',');
  return (
    <View style={{ overflow: 'hidden', paddingHorizontal: wide ? 64 : 20, paddingTop: 28, minHeight: 844 }}>
      <View style={s.micro}>
        <Text variant="label">{d.tipo}</Text>
        <Text variant="label">Diciembre 2026</Text>
      </View>
      <View style={line} />
      <View style={{ position: 'absolute', right: wide ? 40 : -150, top: wide ? 60 : 206 }}>
        <SplitCircle size={circulo} apart={0.25} shift={0.4} />
      </View>
      <Text style={[s.hero, { fontSize: hero, lineHeight: hero * 0.94, marginTop: 18, maxWidth: wide ? 620 : 300 }]}>
        {d.nombre}
      </Text>
      <View style={{ height: wide ? 60 : 118 }} />
      <Text variant="label">{d.neto >= 0 ? 'A tu favor' : 'Te toca poner'}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Text style={[s.hero, { fontSize: hero * 1.5, lineHeight: hero * 1.5 }]}>{entero[0]}</Text>
        <Text style={[s.hero, { fontSize: hero * 0.5, lineHeight: hero * 0.72 }]}>,{entero[1]}</Text>
      </View>
      <View style={[line, { marginTop: 12 }]} />
      {d.gastos.slice(0, 5).map((e, i) => (
        <Animated.View key={e.id} entering={FadeInDown.delay(i * 40).duration(240)}>
          <View style={s.fila}>
            <Text style={s.dia}>{e.spent_at.slice(8, 10)}</Text>
            <View style={{ flex: 1 }}>
              <Text variant="heading">{e.description}</Text>
              <Text variant="caption" tone="muted">
                {e.status === 'pending' ? 'Espera tu visto bueno' : `Pagó ${d.quien(e.payers[0].member_id)}`}
              </Text>
            </View>
            <Text variant="amount" style={e.status === 'pending' ? s.marca : null}>
              {formatCents(e.amount_cents, d.divisa)}
            </Text>
          </View>
          <View style={[line, { backgroundColor: colors.border }]} />
        </Animated.View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  micro: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 10 },
  hero: { fontFamily: fonts.semibold, letterSpacing: -3.4 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14 },
  dia: { fontFamily: fonts.regular, fontSize: 30, lineHeight: 34, width: 44, letterSpacing: -1 },
  marca: { backgroundColor: brand.alba, paddingHorizontal: 8, borderRadius: 4, overflow: 'hidden' },
});
