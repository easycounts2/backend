import type { ComponentRef, Ref } from 'react';
import { StyleSheet, View } from 'react-native';

import { Mark } from '@/components/brand';
import { Text } from '@/components/ui';
import { brand } from '@/theme/tokens';

import { CARD_FONTS } from './drawShareCard';
import type { ShareCardText } from './shareCard';

/** Ancho medio de una letra en negrita, en partes de su cuerpo. */
const COUNT_EM = 0.55;

/** Tarjeta cuadrada con la marca. Colores fijos (Noche, Papel y Cielo) para que salga igual en modo claro y oscuro. */
export type ShareCardRef = ComponentRef<typeof View>;

export function ShareCard({ text, size = 320, ref }: { text: ShareCardText; size?: number; ref?: Ref<ShareCardRef> }) {
  const k = size / 320;
  // Como en la imagen que se comparte: si el recuento no cabe en una línea, encoge en vez de partirse.
  const count = 40 * k * Math.min(1, 272 / (text.count.length * COUNT_EM * 40));
  return (
    <View
      ref={ref}
      collapsable={false}
      accessible
      accessibilityRole="image"
      accessibilityLabel={[text.month, text.count, ...text.top, text.closing].join('. ')}
      style={[styles.card, { width: size, height: size, padding: 24 * k, borderRadius: 22 * k }]}>
      <View style={styles.head}>
        <Text style={[styles.month, { fontSize: 15 * k }]}>{text.month}</Text>
        <Mark size={56 * k} ring={brand.papel} bar={brand.cielo} />
      </View>
      <Text
        style={[styles.count, { fontSize: count, lineHeight: 1.15 * count, letterSpacing: -0.03 * count }]}
        numberOfLines={1}>
        {text.count}
      </Text>
      <View style={{ gap: 6 * k }}>
        {text.top.map((line) => (
          <Text key={line} style={[styles.line, { fontSize: 16 * k }]}>
            {line}
          </Text>
        ))}
      </View>
      <View style={styles.foot}>
        <Text style={[styles.closing, { fontSize: 14 * k }]}>{text.closing}</Text>
        <Text style={[styles.brand, { fontSize: 16 * k }]}>{text.brand}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: brand.noche, justifyContent: 'space-between', overflow: 'hidden' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  month: { color: brand.papel, textTransform: 'capitalize' },
  count: { color: brand.papel, fontFamily: CARD_FONTS.bold },
  line: { color: brand.papel },
  foot: { gap: 4 },
  closing: { color: brand.papel },
  brand: { color: brand.cielo, fontFamily: CARD_FONTS.bold },
});
